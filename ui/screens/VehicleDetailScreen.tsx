import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../contexts/AuthContext';
import { AnchorInfo, HistoryEvent, api } from '../../services/api';
import { AnchorModal, formatAnchorRadius } from '../../components/AnchorModal';
import { ShareModal } from '../../components/ShareModal';
import { formatSaoPauloDateTime } from '../../utils/date';
import { Palette, LIST_BOTTOM_PADDING, MIN_TOUCH } from '../theme/theme';
import { useTheme } from '../theme/ThemeContext';
import { ScreenName, Vehicle } from '../types';
import { formatKmBR } from '../adapters';
import { Card, GhostButton, PrimaryButton, ScreenHeader, StatusPill } from '../components/ui';
import { LiveMapbox } from '../components/LiveMapbox';

type HistoryRange = 'today' | 'yesterday' | '24h' | '7d';

function getHistoryWindow(range: HistoryRange): { from: string; to: string } {
  const now = new Date();
  const to = now.toISOString();
  if (range === '24h') {
    return { from: new Date(now.getTime() - 24 * 3600_000).toISOString(), to };
  }
  if (range === '7d') {
    return { from: new Date(now.getTime() - 7 * 86_400_000).toISOString(), to };
  }
  // America/Sao_Paulo (UTC-03:00)
  const ymd = now.toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
  const todayStartMs = Date.parse(`${ymd}T00:00:00-03:00`);
  if (range === 'today') {
    return { from: new Date(todayStartMs).toISOString(), to };
  }
  return {
    from: new Date(todayStartMs - 86_400_000).toISOString(),
    to: new Date(todayStartMs - 1000).toISOString(),
  };
}

export function VehicleDetailScreen({
  vehicle,
  kmToday,
  navigate,
  onOpenMaintenance,
  onOpenTrackerTest,
  onVehicleChanged,
}: {
  vehicle: Vehicle;
  kmToday: number | null;
  navigate: (s: ScreenName) => void;
  onOpenMaintenance: (vehicleId: string) => void;
  onOpenTrackerTest: (vehicleId: string) => void;
  onVehicleChanged: () => void;
}) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { token, mapProvider, canBlockVehicles } = useAuth();

  const [confirmAction, setConfirmAction] = useState<'block' | 'unblock' | null>(null);
  const [cmdLoading, setCmdLoading] = useState(false);

  const [anchor, setAnchor] = useState<AnchorInfo>({
    active: vehicle.raw.anchor_active,
    radius_m: 50,
  });
  const [anchorModalOpen, setAnchorModalOpen] = useState(false);
  const [anchorLoading, setAnchorLoading] = useState(false);

  const [shareModalOpen, setShareModalOpen] = useState(false);

  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyRange, setHistoryRange] = useState<HistoryRange>('today');
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [routeCoords, setRouteCoords] = useState<Array<[number, number]>>([]);
  const [historyEvents, setHistoryEvents] = useState<HistoryEvent[]>([]);

  const loadAnchor = useCallback(async () => {
    if (!token) return;
    try {
      const a = await api.getAnchor(token, vehicle.id);
      setAnchor(a);
    } catch {
      // non-fatal
    }
  }, [token, vehicle.id]);

  useEffect(() => {
    void loadAnchor();
  }, [loadAnchor]);

  const loadHistory = useCallback(
    async (range: HistoryRange) => {
      if (!token) return;
      setHistoryLoading(true);
      setHistoryError(null);
      try {
        const win = getHistoryWindow(range);
        const data = await api.getHistory(token, vehicle.id, win.from, win.to);
        const coords: Array<[number, number]> = data.points
          .filter(
            (p) =>
              Number.isFinite(p.latitude) &&
              Number.isFinite(p.longitude) &&
              !(p.latitude === 0 && p.longitude === 0)
          )
          .map((p) => [p.longitude, p.latitude]);
        setRouteCoords(coords);
        setHistoryEvents(data.events);
      } catch (err: any) {
        setHistoryError(err?.message || 'Não foi possível carregar o histórico.');
        setRouteCoords([]);
        setHistoryEvents([]);
      } finally {
        setHistoryLoading(false);
      }
    },
    [token, vehicle.id]
  );

  const handleToggleHistory = () => {
    const next = !historyOpen;
    setHistoryOpen(next);
    if (next) {
      void loadHistory(historyRange);
    } else {
      setRouteCoords([]);
    }
  };

  const handleSelectRange = (r: HistoryRange) => {
    setHistoryRange(r);
    void loadHistory(r);
  };

  const handleExecuteCommand = async () => {
    if (!token || !confirmAction) return;
    const type = confirmAction;
    setCmdLoading(true);
    try {
      const res = await api.sendCommand(token, {
        vehicle_id: vehicle.id,
        type,
        raw: vehicle.raw.raw,
      });
      setConfirmAction(null);
      onVehicleChanged();
      Alert.alert(
        type === 'block' ? 'Bloqueio enviado' : 'Desbloqueio enviado',
        res.status === 'queued'
          ? 'O rastreador está sem conexão agora. O comando ficou na fila e será executado assim que comunicar.'
          : 'O comando foi enviado imediatamente ao rastreador.'
      );
    } catch (err: any) {
      setConfirmAction(null);
      Alert.alert(
        'Não foi possível enviar o comando',
        err?.message || 'Tente novamente em instantes.'
      );
    } finally {
      setCmdLoading(false);
    }
  };

  const handleActivateAnchor = async (radius: number) => {
    if (!token) return;
    setAnchorLoading(true);
    try {
      const updated = await api.setAnchor(token, {
        vehicle_id: vehicle.id,
        action: 'on',
        radius_m: radius,
      });
      setAnchor({ ...updated, active: true, radius_m: updated.radius_m || radius });
      setAnchorModalOpen(false);
      onVehicleChanged();
      Alert.alert('Âncora ativada', `Perímetro de ${formatAnchorRadius(radius)} ativado.`);
    } catch (err: any) {
      Alert.alert('Erro ao ativar âncora', err?.message || 'Tente novamente.');
    } finally {
      setAnchorLoading(false);
    }
  };

  const handleDeactivateAnchor = async () => {
    if (!token) return;
    setAnchorLoading(true);
    try {
      await api.setAnchor(token, { vehicle_id: vehicle.id, action: 'off' });
      setAnchor({ active: false, radius_m: anchor.radius_m });
      setAnchorModalOpen(false);
      onVehicleChanged();
      Alert.alert('Âncora desativada', 'A proteção por âncora foi desligada.');
    } catch (err: any) {
      Alert.alert('Erro ao desativar âncora', err?.message || 'Tente novamente.');
    } finally {
      setAnchorLoading(false);
    }
  };

  const allowedToBlock = canBlockVehicles && vehicle.canBlock;

  return (
    <View style={{ flex: 1 }}>
      <ScreenHeader
        title={vehicle.model}
        subtitle={`${vehicle.plate} · ${vehicle.type}`}
        onBack={() => navigate('veiculos')}
      />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <LiveMapbox
          vehicles={[vehicle]}
          height={300}
          mapProvider={mapProvider}
          focusVehicleId={vehicle.id}
          anchor={anchor}
          routeCoords={historyOpen ? routeCoords : undefined}
        />

        <Card>
          <View style={styles.rowBetween}>
            <Text style={styles.model}>{vehicle.model}</Text>
            <StatusPill status={vehicle.status} offline={vehicle.offline} />
          </View>
          <Text style={styles.muted}>
            {vehicle.address || 'Endereço não disponível'} · atualizado {vehicle.updatedAgo}
          </Text>
          {anchor.active ? (
            <View style={styles.anchorChip}>
              <Ionicons name="shield-checkmark" size={16} color={colors.primary} />
              <Text style={styles.anchorChipText}>
                Âncora ativa ({formatAnchorRadius(anchor.radius_m)})
              </Text>
            </View>
          ) : null}
          <View style={styles.stats}>
            <View style={styles.statBox}>
              <Text style={styles.speed}>
                {vehicle.speedKmh}
                <Text style={styles.unit}> km/h</Text>
              </Text>
              <Text style={styles.muted}>Velocidade atual</Text>
            </View>
            <View style={styles.statBox}>
              <Text style={styles.statValue}>{vehicle.ignition ? 'Ligada' : 'Desligada'}</Text>
              <Text style={styles.muted}>Ignição</Text>
            </View>
            <View style={styles.statBox}>
              <Text style={styles.statValue}>
                {vehicle.batteryPercent !== null ? `${vehicle.batteryPercent}%` : '—'}
              </Text>
              <Text style={styles.muted}>Bateria</Text>
            </View>
            <View style={styles.statBox}>
              <Text style={styles.statValue}>{vehicle.signal}</Text>
              <Text style={styles.muted}>Sinal</Text>
            </View>
          </View>
          <Text style={styles.muted}>
            Distância hoje: {kmToday !== null ? formatKmBR(kmToday, kmToday < 10 ? 1 : 0) : '0 km'}
          </Text>
        </Card>

        <View style={styles.actions}>
          {allowedToBlock ? (
            <>
              <View style={styles.actionHalf}>
                <PrimaryButton
                  label="Bloquear"
                  icon="lock-closed"
                  onPress={() => setConfirmAction('block')}
                />
              </View>
              <View style={styles.actionHalf}>
                <GhostButton
                  label="Desbloquear"
                  icon="lock-open"
                  onPress={() => setConfirmAction('unblock')}
                />
              </View>
            </>
          ) : null}
          <View style={styles.actionHalf}>
            <GhostButton
              label={anchor.active ? 'Âncora ativa' : 'Âncora'}
              icon="boat"
              onPress={() => setAnchorModalOpen(true)}
            />
          </View>
          <View style={styles.actionHalf}>
            <GhostButton
              label="Compartilhar"
              icon="share-social"
              onPress={() => setShareModalOpen(true)}
            />
          </View>
          <View style={styles.actionHalf}>
            <GhostButton
              label={historyOpen ? 'Ocultar histórico' : 'Histórico'}
              icon="time"
              onPress={handleToggleHistory}
            />
          </View>
          <View style={styles.actionHalf}>
            <GhostButton
              label="Manutenção"
              icon="construct"
              onPress={() => onOpenMaintenance(vehicle.id)}
            />
          </View>
          <View style={styles.actionFull}>
            <GhostButton
              label={
                vehicle.trackerTestRequired
                  ? 'Testar rastreador (pendente)'
                  : 'Testar rastreador'
              }
              icon="checkmark-done-circle-outline"
              onPress={() => onOpenTrackerTest(vehicle.id)}
            />
          </View>
        </View>

        {historyOpen ? (
          <Card style={{ gap: 12 }}>
            <Text style={styles.sectionTitle}>Histórico de trajetos</Text>
            <View style={styles.rangeRow}>
              {(
                [
                  ['today', 'Hoje'],
                  ['yesterday', 'Ontem'],
                  ['24h', '24h'],
                  ['7d', '7 dias'],
                ] as const
              ).map(([key, label]) => (
                <Pressable
                  key={key}
                  accessibilityRole="button"
                  accessibilityLabel={label}
                  accessibilityState={{ selected: historyRange === key }}
                  hitSlop={4}
                  onPress={() => handleSelectRange(key)}
                  style={[
                    styles.rangeChip,
                    historyRange === key && styles.rangeChipActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.rangeText,
                      historyRange === key && styles.rangeTextActive,
                    ]}
                  >
                    {label}
                  </Text>
                </Pressable>
              ))}
            </View>

            {historyLoading ? (
              <View style={styles.histCenter}>
                <ActivityIndicator size="small" color={colors.primary} />
                <Text style={styles.muted}>Carregando trajeto...</Text>
              </View>
            ) : historyError ? (
              <Text style={styles.errorText}>{historyError}</Text>
            ) : routeCoords.length === 0 && historyEvents.length === 0 ? (
              <Text style={styles.muted}>Nenhum deslocamento registrado neste período.</Text>
            ) : (
              <View style={{ gap: 10 }}>
                <Text style={styles.muted}>
                  {routeCoords.length} pontos registrados no mapa acima.
                </Text>
                {historyEvents.slice(0, 20).map((ev) => (
                  <View key={ev.id} style={styles.eventRow}>
                    <Ionicons
                      name={
                        ev.type === 'start'
                          ? 'play-circle'
                          : ev.type === 'stop'
                            ? 'pause-circle'
                            : 'flag'
                      }
                      size={20}
                      color={ev.type === 'stop' ? colors.amber : colors.primary}
                    />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.eventTitle}>
                        {ev.title} · {formatSaoPauloDateTime(ev.at)}
                      </Text>
                      {ev.address ? (
                        <Text style={styles.muted} numberOfLines={2}>
                          {ev.address}
                        </Text>
                      ) : null}
                    </View>
                  </View>
                ))}
              </View>
            )}
          </Card>
        ) : null}
      </ScrollView>

      {/* Modal de confirmação de bloqueio/desbloqueio (imediato, independente da velocidade) */}
      <Modal
        visible={confirmAction !== null}
        transparent
        animationType="fade"
        onRequestClose={() => !cmdLoading && setConfirmAction(null)}
      >
        <View style={styles.modalRoot}>
          <Pressable
            accessibilityLabel="Cancelar comando"
            style={styles.backdrop}
            onPress={() => !cmdLoading && setConfirmAction(null)}
          />
          <View style={styles.modalCard}>
            <Ionicons
              name={confirmAction === 'block' ? 'warning' : 'lock-open'}
              size={34}
              color={colors.primary}
            />
            <Text style={styles.modalTitle}>
              {confirmAction === 'block' ? 'Bloquear veículo?' : 'Desbloquear veículo?'}
            </Text>
            <Text style={styles.modalText}>
              {confirmAction === 'block'
                ? `Você está prestes a enviar o comando de bloqueio imediato para ${vehicle.model} (${vehicle.plate})${vehicle.speedKmh > 0 ? `. Velocidade atual: ${vehicle.speedKmh} km/h.` : '.'}`
                : `Você está prestes a desbloquear ${vehicle.model} (${vehicle.plate}).`}
            </Text>
            <PrimaryButton
              label={
                confirmAction === 'block'
                  ? `Bloquear ${vehicle.plate}`
                  : `Desbloquear ${vehicle.plate}`
              }
              icon={confirmAction === 'block' ? 'lock-closed' : 'lock-open'}
              loading={cmdLoading}
              onPress={handleExecuteCommand}
            />
            <GhostButton
              label="Cancelar"
              disabled={cmdLoading}
              onPress={() => setConfirmAction(null)}
            />
          </View>
        </View>
      </Modal>

      <AnchorModal
        visible={anchorModalOpen}
        onClose={() => setAnchorModalOpen(false)}
        vehiclePlate={vehicle.plate}
        vehicleModel={vehicle.model}
        isActive={anchor.active}
        currentRadius={anchor.radius_m || 50}
        loading={anchorLoading}
        onActivate={handleActivateAnchor}
        onDeactivate={handleDeactivateAnchor}
      />

      <ShareModal
        visible={shareModalOpen}
        onClose={() => setShareModalOpen(false)}
        vehicleId={vehicle.id}
        vehiclePlate={vehicle.plate}
        vehicleModel={vehicle.model}
        token={token}
      />
    </View>
  );
}

function createStyles(colors: Palette) {
  return StyleSheet.create({
    content: { padding: 16, paddingTop: 6, paddingBottom: LIST_BOTTOM_PADDING, gap: 16 },
    rowBetween: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
      flexWrap: 'wrap',
    },
    model: { fontSize: 20, fontWeight: '900', color: colors.text, flexShrink: 1 },
    muted: { color: colors.muted, fontSize: 13.5, lineHeight: 19 },
    anchorChip: {
      alignSelf: 'flex-start',
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      marginTop: 8,
      backgroundColor: colors.primarySoft,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 999,
    },
    anchorChipText: { color: colors.primary, fontWeight: '800', fontSize: 12.5 },
    stats: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginVertical: 12 },
    statBox: {
      flexGrow: 1,
      flexBasis: '42%',
      backgroundColor: colors.roseBg,
      borderRadius: 16,
      padding: 12,
      minHeight: 76,
      justifyContent: 'center',
    },
    speed: { fontSize: 34, fontWeight: '900', color: colors.text },
    unit: { fontSize: 15, color: colors.muted },
    statValue: { fontSize: 18, fontWeight: '900', color: colors.text },
    actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
    actionHalf: { flexGrow: 1, flexBasis: '46%' },
    actionFull: { width: '100%' },
    sectionTitle: { fontSize: 18, fontWeight: '900', color: colors.text },
    rangeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    rangeChip: {
      minHeight: MIN_TOUCH - 6,
      justifyContent: 'center',
      paddingHorizontal: 14,
      borderRadius: 999,
      backgroundColor: colors.input,
      borderWidth: 1,
      borderColor: colors.border,
    },
    rangeChipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
    rangeText: { color: colors.text, fontWeight: '700', fontSize: 13.5 },
    rangeTextActive: { color: colors.onPrimary },
    histCenter: { paddingVertical: 16, alignItems: 'center', gap: 8 },
    errorText: { color: colors.primary, fontWeight: '700', fontSize: 14 },
    eventRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 10,
      paddingVertical: 6,
      borderTopWidth: 1,
      borderTopColor: colors.border,
    },
    eventTitle: { color: colors.text, fontWeight: '800', fontSize: 14 },
    modalRoot: { flex: 1, justifyContent: 'center', padding: 22 },
    backdrop: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: colors.backdrop,
    },
    modalCard: {
      backgroundColor: colors.card,
      borderRadius: 24,
      padding: 22,
      gap: 14,
      zIndex: 2,
      elevation: 6,
      borderWidth: 1,
      borderColor: colors.border,
    },
    modalTitle: { fontSize: 21, fontWeight: '900', color: colors.text },
    modalText: { fontSize: 15, lineHeight: 22, color: colors.muted },
  });
}
