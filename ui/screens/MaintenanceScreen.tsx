import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../contexts/AuthContext';
import { getVehicleTopSprite } from '../../contexts/VehicleIconContext';
import { VehicleMaintenanceData, api } from '../../services/api';
import { Palette, LIST_BOTTOM_PADDING, MIN_TOUCH } from '../theme/theme';
import { useTheme } from '../theme/ThemeContext';
import { ScreenName, Vehicle } from '../types';
import { Card, ErrorBanner, GhostButton, PrimaryButton, ScreenHeader } from '../components/ui';

export function MaintenanceScreen({
  initialVehicleId,
  fleetVehicles,
  navigate,
}: {
  initialVehicleId?: string | null;
  fleetVehicles: Vehicle[];
  navigate: (s: ScreenName) => void;
}) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { token } = useAuth();

  const [vehiclesData, setVehiclesData] = useState<VehicleMaintenanceData[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(initialVehicleId ?? null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [addModalOpen, setAddModalOpen] = useState(false);
  const [planName, setPlanName] = useState('');
  const [planIntervalKm, setPlanIntervalKm] = useState('');
  const [planLastDoneKm, setPlanLastDoneKm] = useState('');
  const [planWarnKm, setPlanWarnKm] = useState('');
  const [saving, setSaving] = useState(false);

  const [odoModalOpen, setOdoModalOpen] = useState(false);
  const [odoValue, setOdoValue] = useState('');

  useEffect(() => {
    if (initialVehicleId) setSelectedId(initialVehicleId);
  }, [initialVehicleId]);

  const load = useCallback(
    async (isRefresh = false) => {
      if (!token) return;
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        const res = await api.getMaintenanceData(token);
        setVehiclesData(res.vehicles);
        setSelectedId((prev) => {
          if (prev && res.vehicles.some((v) => String(v.vehicle_id) === String(prev))) {
            return prev;
          }
          if (
            initialVehicleId &&
            res.vehicles.some((v) => String(v.vehicle_id) === String(initialVehicleId))
          ) {
            return initialVehicleId;
          }
          return res.vehicles[0] ? String(res.vehicles[0].vehicle_id) : null;
        });
      } catch (err: any) {
        setError(err?.message || 'Não foi possível carregar as manutenções.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [token, initialVehicleId]
  );

  useEffect(() => {
    void load();
  }, [load]);

  const current = useMemo(
    () =>
      vehiclesData.find((v) => String(v.vehicle_id) === String(selectedId)) ??
      vehiclesData[0] ??
      null,
    [vehiclesData, selectedId]
  );

  const matchedFleet = useMemo(
    () =>
      current
        ? fleetVehicles.find((v) => v.id === String(current.vehicle_id)) ?? null
        : null,
    [fleetVehicles, current]
  );

  const plans = current?.plans ?? [];
  const records = current?.records ?? [];
  const currentKm = current?.odometer_km ?? 0;
  const soon = plans.filter((p) => p.status === 'expired' || p.status === 'warning');

  const handleSavePlan = async () => {
    if (!token || !current) return;
    const title = planName.trim();
    if (!title) {
      Alert.alert('Nome obrigatório', 'Informe o nome da manutenção (ex: Troca de óleo).');
      return;
    }
    const intervalNum = planIntervalKm.replace(/\D/g, '')
      ? Number(planIntervalKm.replace(/\D/g, ''))
      : null;
    const lastDoneNum = planLastDoneKm.replace(/\D/g, '')
      ? Number(planLastDoneKm.replace(/\D/g, ''))
      : null;
    const warnNum = planWarnKm.replace(/\D/g, '')
      ? Number(planWarnKm.replace(/\D/g, ''))
      : null;

    if (!intervalNum || intervalNum <= 0) {
      Alert.alert('Intervalo obrigatório', 'Informe a cada quantos km a manutenção deve ocorrer.');
      return;
    }

    setSaving(true);
    try {
      await api.saveMaintenancePlan(token, {
        vehicle_id: String(current.vehicle_id),
        title,
        interval_km: intervalNum,
        last_done_km: lastDoneNum,
        warn_km: warnNum,
      });
      setAddModalOpen(false);
      setPlanName('');
      setPlanIntervalKm('');
      setPlanLastDoneKm('');
      setPlanWarnKm('');
      await load(true);
    } catch (err: any) {
      Alert.alert('Erro ao salvar', err?.message || 'Tente novamente.');
    } finally {
      setSaving(false);
    }
  };

  const handleCompletePlan = (planId: string | number, title: string) => {
    if (!token || !current) return;
    Alert.alert(
      'Marcar como feita?',
      `Registrar "${title}" como concluída com ${currentKm.toLocaleString('pt-BR')} km?`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Concluir',
          onPress: async () => {
            try {
              await api.completeMaintenancePlan(token, {
                vehicle_id: String(current.vehicle_id),
                plan_id: String(planId),
              });
              await load(true);
            } catch (err: any) {
              Alert.alert('Erro', err?.message || 'Não foi possível concluir.');
            }
          },
        },
      ]
    );
  };

  const handleDeletePlan = (planId: string | number, title: string) => {
    if (!token || !current) return;
    Alert.alert('Excluir plano?', `Deseja remover "${title}"?`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Excluir',
        style: 'destructive',
        onPress: async () => {
          try {
            await api.deleteMaintenancePlan(token, {
              vehicle_id: String(current.vehicle_id),
              plan_id: String(planId),
            });
            await load(true);
          } catch (err: any) {
            Alert.alert('Erro', err?.message || 'Não foi possível excluir.');
          }
        },
      },
    ]);
  };

  const handleSaveOdometer = async () => {
    if (!token || !current) return;
    const num = Number(odoValue.replace(/\D/g, ''));
    if (!Number.isFinite(num) || num < 0) {
      Alert.alert('Valor inválido', 'Informe uma quilometragem válida.');
      return;
    }
    setSaving(true);
    try {
      await api.setOdometer(token, String(current.vehicle_id), num);
      setOdoModalOpen(false);
      await load(true);
    } catch (err: any) {
      Alert.alert('Erro', err?.message || 'Não foi possível atualizar o hodômetro.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={{ flex: 1 }}>
      <ScreenHeader
        title="Manutenção"
        subtitle="Acompanhe revisões e trocas"
        onBack={() => navigate('veiculos')}
      />
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => load(true)}
            tintColor={colors.primary}
            colors={[colors.primary]}
          />
        }
      >
        {error ? <ErrorBanner message={error} onRetry={() => load()} /> : null}

        {loading && vehiclesData.length === 0 ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" color={colors.primary} />
            <Text style={styles.muted}>Carregando manutenções...</Text>
          </View>
        ) : !current ? (
          <Card style={styles.emptyCard}>
            <Ionicons name="construct-outline" size={34} color={colors.muted} />
            <Text style={styles.sectionTitle}>Nenhum veículo disponível</Text>
            <Text style={styles.muted}>Quando houver veículos vinculados, eles aparecerão aqui.</Text>
          </Card>
        ) : (
          <>
            {vehiclesData.length > 1 ? (
              <ScrollView
                horizontal
                nestedScrollEnabled
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.pickerRow}
              >
                {vehiclesData.map((v) => {
                  const active = String(v.vehicle_id) === String(current.vehicle_id);
                  return (
                    <Pressable
                      key={String(v.vehicle_id)}
                      accessibilityRole="button"
                      accessibilityLabel={`Selecionar veículo ${v.plate}`}
                      accessibilityState={{ selected: active }}
                      hitSlop={4}
                      onPress={() => setSelectedId(String(v.vehicle_id))}
                      style={[styles.chip, active && styles.chipActive]}
                    >
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>
                        {v.plate}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            ) : null}

            {soon.length > 0 ? (
              <View style={styles.warning}>
                <Ionicons name="notifications" size={24} color={colors.amber} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.warningTitle}>
                    {soon.length === 1
                      ? '1 manutenção requer atenção'
                      : `${soon.length} manutenções requerem atenção`}
                  </Text>
                  <Text style={styles.muted}>
                    {soon[0].title}:{' '}
                    {soon[0].remaining_km <= 0
                      ? `vencida há ${Math.abs(soon[0].remaining_km).toLocaleString('pt-BR')} km`
                      : `faltam ${soon[0].remaining_km.toLocaleString('pt-BR')} km`}
                  </Text>
                </View>
              </View>
            ) : null}

            <Card style={styles.vehicleCard}>
              <View style={styles.vehicleIcon}>
                <Image
                  source={getVehicleTopSprite(matchedFleet?.mapIcon ?? 'car')}
                  style={{ width: 44, height: 44 }}
                  resizeMode="contain"
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.vehicleModel}>{current.model || current.plate}</Text>
                <Text style={styles.muted}>{current.plate}</Text>
                <Text style={styles.km}>
                  {currentKm > 0 ? `${currentKm.toLocaleString('pt-BR')} km` : 'Sem registro'}
                </Text>
                <Text style={styles.muted}>Quilometragem atual</Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Atualizar quilometragem"
                hitSlop={8}
                onPress={() => {
                  setOdoValue(currentKm > 0 ? String(currentKm) : '');
                  setOdoModalOpen(true);
                }}
                style={styles.odoEditBtn}
              >
                <Ionicons name="create-outline" size={20} color={colors.primary} />
              </Pressable>
            </Card>

            <Text style={styles.sectionTitle}>Manutenções periódicas</Text>
            {plans.length === 0 ? (
              <Card>
                <Text style={styles.muted}>
                  Nenhuma manutenção periódica cadastrada para este veículo.
                </Text>
              </Card>
            ) : (
              <View style={{ gap: 12 }}>
                {plans.map((p) => {
                  const overdue = p.status === 'expired';
                  const near = p.status === 'warning';
                  const ratio =
                    p.interval_km > 0
                      ? Math.min(1, Math.max(0, 1 - p.remaining_km / p.interval_km))
                      : 0;
                  const nextKm = p.raw?.next_km != null ? Number(p.raw.next_km) : null;
                  return (
                    <Card
                      key={String(p.id)}
                      style={near || overdue ? styles.cardWarn : undefined}
                    >
                      <View style={styles.rowBetween}>
                        <Text style={styles.itemTitle}>{p.title}</Text>
                        <Text
                          style={[
                            styles.remaining,
                            overdue && { color: colors.primary },
                            near && { color: colors.amber },
                          ]}
                        >
                          {p.interval_km > 0
                            ? overdue
                              ? `Vencida há ${Math.abs(p.remaining_km).toLocaleString('pt-BR')} km`
                              : `Faltam ${p.remaining_km.toLocaleString('pt-BR')} km`
                            : 'Sem intervalo'}
                        </Text>
                      </View>
                      <Text style={styles.muted}>
                        {p.interval_km > 0
                          ? `A cada ${p.interval_km.toLocaleString('pt-BR')} km`
                          : ''}
                        {nextKm !== null && Number.isFinite(nextKm)
                          ? ` · próxima: ${Math.round(nextKm).toLocaleString('pt-BR')} km`
                          : ''}
                      </Text>
                      <View pointerEvents="none" style={styles.track}>
                        <View
                          style={[
                            styles.fill,
                            { width: `${Math.round(ratio * 100)}%` },
                            overdue && { backgroundColor: colors.primary },
                            near && { backgroundColor: '#F2B705' },
                          ]}
                        />
                      </View>
                      <View style={styles.planActions}>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Marcar ${p.title} como feita`}
                          hitSlop={6}
                          onPress={() => handleCompletePlan(p.id, p.title)}
                          style={styles.planActionBtn}
                        >
                          <Ionicons name="checkmark-circle-outline" size={18} color={colors.green} />
                          <Text style={[styles.planActionText, { color: colors.green }]}>
                            Feita
                          </Text>
                        </Pressable>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Excluir ${p.title}`}
                          hitSlop={6}
                          onPress={() => handleDeletePlan(p.id, p.title)}
                          style={styles.planActionBtn}
                        >
                          <Ionicons name="trash-outline" size={18} color={colors.primary} />
                          <Text style={[styles.planActionText, { color: colors.primary }]}>
                            Excluir
                          </Text>
                        </Pressable>
                      </View>
                    </Card>
                  );
                })}
              </View>
            )}

            <PrimaryButton
              label="Adicionar manutenção"
              icon="add"
              onPress={() => setAddModalOpen(true)}
            />

            <Text style={styles.sectionTitle}>Histórico de manutenções</Text>
            {records.length === 0 ? (
              <Card>
                <Text style={styles.muted}>Nenhum registro de manutenção concluída ainda.</Text>
              </Card>
            ) : (
              <Card style={{ gap: 12 }}>
                {records.map((h) => (
                  <View key={String(h.id)} style={styles.historyRow}>
                    <Ionicons
                      name={h.status === 'done' ? 'checkmark-circle' : 'time-outline'}
                      size={24}
                      color={h.status === 'done' ? colors.green : colors.amber}
                    />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.itemTitle}>{h.description}</Text>
                      <Text style={styles.muted}>
                        {h.formatted_date}
                        {h.technician ? ` · ${h.technician}` : ''} · {h.status_label}
                      </Text>
                    </View>
                  </View>
                ))}
              </Card>
            )}
          </>
        )}
      </ScrollView>

      {/* Modal: Adicionar plano preventivo */}
      <Modal
        visible={addModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => !saving && setAddModalOpen(false)}
      >
        <View style={styles.modalRoot}>
          <Pressable
            accessibilityLabel="Fechar"
            style={styles.backdrop}
            onPress={() => !saving && setAddModalOpen(false)}
          />
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Nova manutenção periódica</Text>
            <TextInput
              style={styles.input}
              placeholder="Nome (ex: Troca de óleo, Correia)"
              placeholderTextColor={colors.muted}
              value={planName}
              onChangeText={setPlanName}
            />
            <TextInput
              style={styles.input}
              placeholder="Intervalo em km (ex: 10000)"
              placeholderTextColor={colors.muted}
              keyboardType="numeric"
              value={planIntervalKm}
              onChangeText={setPlanIntervalKm}
            />
            <TextInput
              style={styles.input}
              placeholder="Última troca em km (opcional)"
              placeholderTextColor={colors.muted}
              keyboardType="numeric"
              value={planLastDoneKm}
              onChangeText={setPlanLastDoneKm}
            />
            <TextInput
              style={styles.input}
              placeholder="Avisar faltando km (opcional)"
              placeholderTextColor={colors.muted}
              keyboardType="numeric"
              value={planWarnKm}
              onChangeText={setPlanWarnKm}
            />
            <PrimaryButton label="Salvar" loading={saving} onPress={handleSavePlan} />
            <GhostButton label="Cancelar" disabled={saving} onPress={() => setAddModalOpen(false)} />
          </View>
        </View>
      </Modal>

      {/* Modal: Atualizar hodômetro */}
      <Modal
        visible={odoModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => !saving && setOdoModalOpen(false)}
      >
        <View style={styles.modalRoot}>
          <Pressable
            accessibilityLabel="Fechar"
            style={styles.backdrop}
            onPress={() => !saving && setOdoModalOpen(false)}
          />
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Atualizar quilometragem</Text>
            <Text style={styles.muted}>
              Informe o valor exato exibido no painel de {current?.plate}.
            </Text>
            <TextInput
              style={styles.input}
              placeholder="Quilometragem atual"
              placeholderTextColor={colors.muted}
              keyboardType="numeric"
              value={odoValue}
              onChangeText={setOdoValue}
            />
            <PrimaryButton label="Salvar km" loading={saving} onPress={handleSaveOdometer} />
            <GhostButton label="Cancelar" disabled={saving} onPress={() => setOdoModalOpen(false)} />
          </View>
        </View>
      </Modal>
    </View>
  );
}

function createStyles(colors: Palette) {
  return StyleSheet.create({
    content: { padding: 16, paddingTop: 6, paddingBottom: LIST_BOTTOM_PADDING, gap: 16 },
    center: { paddingVertical: 30, alignItems: 'center', gap: 10 },
    emptyCard: { alignItems: 'center', gap: 8, paddingVertical: 28 },
    pickerRow: { gap: 10, paddingVertical: 2 },
    chip: {
      minHeight: MIN_TOUCH,
      justifyContent: 'center',
      paddingHorizontal: 16,
      borderRadius: 999,
      backgroundColor: colors.input,
      borderWidth: 1,
      borderColor: colors.border,
    },
    chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
    chipText: { fontWeight: '800', color: colors.text },
    chipTextActive: { color: colors.onPrimary },
    warning: {
      flexDirection: 'row',
      gap: 12,
      alignItems: 'center',
      backgroundColor: colors.amberSoft,
      borderRadius: 18,
      padding: 16,
    },
    warningTitle: { fontWeight: '900', color: colors.text },
    muted: { color: colors.muted, fontSize: 13.5, lineHeight: 19 },
    vehicleCard: { flexDirection: 'row', alignItems: 'center', gap: 14 },
    vehicleIcon: {
      width: 64,
      height: 64,
      borderRadius: 16,
      backgroundColor: colors.primarySoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    vehicleModel: { fontSize: 17, fontWeight: '900', color: colors.text },
    km: { fontSize: 20, fontWeight: '900', color: colors.text, marginTop: 4 },
    odoEditBtn: {
      width: MIN_TOUCH,
      height: MIN_TOUCH,
      borderRadius: 14,
      backgroundColor: colors.primarySoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    sectionTitle: { fontSize: 18, fontWeight: '900', color: colors.text },
    cardWarn: { backgroundColor: colors.warnBg, borderColor: colors.warnBorder },
    rowBetween: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      gap: 10,
      flexWrap: 'wrap',
      marginBottom: 4,
    },
    itemTitle: { fontWeight: '800', color: colors.text, fontSize: 15.5, flexShrink: 1 },
    remaining: { fontWeight: '900', color: colors.green },
    track: {
      height: 8,
      borderRadius: 4,
      backgroundColor: colors.graySoft,
      marginTop: 10,
      overflow: 'hidden',
    },
    fill: { height: 8, borderRadius: 4, backgroundColor: colors.green },
    planActions: { flexDirection: 'row', gap: 16, marginTop: 12 },
    planActionBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      minHeight: MIN_TOUCH - 4,
      paddingHorizontal: 8,
    },
    planActionText: { fontWeight: '800', fontSize: 14 },
    historyRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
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
      gap: 12,
      zIndex: 2,
      elevation: 6,
      borderWidth: 1,
      borderColor: colors.border,
    },
    modalTitle: { fontSize: 20, fontWeight: '900', color: colors.text },
    input: {
      minHeight: MIN_TOUCH + 6,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.input,
      paddingHorizontal: 14,
      color: colors.text,
      fontSize: 15.5,
    },
  });
}
