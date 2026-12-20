import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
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
import { MileageResponse } from '../../services/api';
import { Palette, LIST_BOTTOM_PADDING, MIN_TOUCH } from '../theme/theme';
import { useTheme } from '../theme/ThemeContext';
import { ScreenName, Vehicle } from '../types';
import { formatKmBR } from '../adapters';
import { Card, ErrorBanner, IconButton, VehicleRow } from '../components/ui';

type PeriodKey = 'today' | 'week' | 'month';
const PERIOD_OPTIONS: { key: PeriodKey; label: string }[] = [
  { key: 'today', label: 'Hoje' },
  { key: 'week', label: 'Semana' },
  { key: 'month', label: 'Mês' },
];

export function HomeScreen({
  vehicles,
  loading,
  refreshing,
  error,
  onRefresh,
  mileage,
  mileageLoading,
  mileagePeriod,
  onChangeMileagePeriod,
  unreadAlerts,
  navigate,
  openVehicle,
  onOpenTrackerTest,
}: {
  vehicles: Vehicle[];
  loading: boolean;
  refreshing: boolean;
  error: string | null;
  onRefresh: () => void;
  mileage: MileageResponse | null;
  mileageLoading: boolean;
  mileagePeriod: PeriodKey;
  onChangeMileagePeriod: (p: PeriodKey) => void;
  unreadAlerts: number;
  navigate: (s: ScreenName) => void;
  openVehicle: (v: Vehicle) => void;
  onOpenTrackerTest: (vehicleId?: string) => void;
}) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { profile, brand, rentalsEnabled } = useAuth();
  const [query, setQuery] = useState('');

  const counts = useMemo(
    () => ({
      total: vehicles.length,
      andando: vehicles.filter((v) => !v.offline && v.status === 'andando').length,
      parado: vehicles.filter((v) => !v.offline && v.status === 'parado').length,
      desligado: vehicles.filter((v) => v.offline || v.status === 'desligado').length,
    }),
    [vehicles]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return vehicles;
    return vehicles.filter((v) =>
      `${v.model} ${v.plate} ${v.address}`.toLowerCase().includes(q)
    );
  }, [vehicles, query]);

  const displayName = profile?.nickname || profile?.user_name || 'Cliente';
  const greetingText = (() => {
    const h = new Date().getHours();
    if (h < 12) return 'Bom dia,';
    if (h < 18) return 'Boa tarde,';
    return 'Boa noite,';
  })();

  const pendingTests = profile?.tracker_tests_pending ?? [];
  const pendingUnblock = profile?.pending_unblock ?? null;

  const buckets = mileage?.buckets ?? [];
  const maxKm = Math.max(0.1, ...buckets.map((b) => b.km));
  const peakIdx =
    buckets.length > 0
      ? buckets.reduce((best, b, idx) => (b.km > buckets[best].km ? idx : best), 0)
      : -1;

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={onRefresh}
          tintColor={colors.primary}
          colors={[colors.primary]}
        />
      }
    >
      <View style={styles.topRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.hello}>{greetingText}</Text>
          <Text style={styles.name}>{displayName}</Text>
          <Text style={styles.muted}>
            {brand?.name ? `${brand.name} · Minha Frota` : 'Minha Frota'}
          </Text>
        </View>
        <IconButton
          icon="notifications"
          label="Alertas"
          badge={unreadAlerts > 0}
          onPress={() => navigate('alertas')}
        />
        <IconButton icon="options" label="Ajustes" onPress={() => navigate('ajustes')} />
      </View>

      {error ? <ErrorBanner message={error} onRetry={onRefresh} /> : null}

      {pendingUnblock ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Concluir desbloqueio pendente do teste do rastreador"
          onPress={() => onOpenTrackerTest(pendingUnblock.vehicle_id)}
          style={({ pressed }) => [styles.alertBanner, pressed && styles.pressed]}
        >
          <Ionicons name="shield-checkmark" size={24} color={colors.primary} />
          <View style={{ flex: 1 }}>
            <Text style={styles.alertBannerTitle}>Desbloqueio pendente</Text>
            <Text style={styles.muted}>
              Retome o teste guiado do veículo {pendingUnblock.plate} para concluir o desbloqueio.
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={colors.primary} />
        </Pressable>
      ) : pendingTests.length > 0 ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Fazer teste guiado do rastreador"
          onPress={() => onOpenTrackerTest(pendingTests[0].vehicle_id)}
          style={({ pressed }) => [styles.testBanner, pressed && styles.pressed]}
        >
          <Ionicons name="checkmark-done-circle" size={24} color={colors.amber} />
          <View style={{ flex: 1 }}>
            <Text style={styles.alertBannerTitle}>Teste guiado pendente</Text>
            <Text style={styles.muted}>
              {pendingTests.length === 1
                ? `Toque para testar o rastreador de ${pendingTests[0].plate}.`
                : `${pendingTests.length} veículos aguardando teste guiado do rastreador.`}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={colors.amber} />
        </Pressable>
      ) : null}

      <View style={styles.search}>
        <Ionicons name="search" size={20} color={colors.muted} />
        <TextInput
          style={styles.searchInput}
          placeholder="Buscar veículo, placa ou endereço..."
          placeholderTextColor={colors.muted}
          value={query}
          onChangeText={setQuery}
          accessibilityLabel="Buscar veículo, placa ou endereço"
          returnKeyType="search"
        />
      </View>

      <View style={styles.grid}>
        <Card style={styles.stat}>
          <Text style={styles.statLabel}>Veículos</Text>
          <Text style={styles.statNumber}>{counts.total}</Text>
          <Text style={styles.muted}>Total na frota</Text>
        </Card>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Em movimento"
          hitSlop={4}
          onPress={() => navigate('veiculos')}
          style={({ pressed }) => [styles.stat, styles.statRed, pressed && styles.pressed]}
        >
          <Text style={styles.statLabelLight}>Em movimento</Text>
          <Text style={styles.statNumberLight}>{counts.andando}</Text>
          <Text style={styles.statSubLight}>Andando agora</Text>
        </Pressable>
        <Card style={styles.stat}>
          <Text style={styles.statLabel}>Parados</Text>
          <Text style={styles.statNumber}>{counts.parado}</Text>
          <Text style={styles.muted}>Em espera</Text>
        </Card>
        <Card style={styles.stat}>
          <Text style={styles.statLabel}>Desligados</Text>
          <Text style={styles.statNumber}>{counts.desligado}</Text>
          <Text style={styles.muted}>Sem atividade</Text>
        </Card>
      </View>

      <View style={styles.quickRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Manutenção"
          hitSlop={6}
          onPress={() => navigate('manutencao')}
          style={({ pressed }) => [styles.quick, pressed && styles.pressed]}
        >
          <Ionicons name="construct" size={22} color={colors.primary} />
          <Text style={styles.quickText}>Manutenção</Text>
        </Pressable>
        {rentalsEnabled ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Locações"
            hitSlop={6}
            onPress={() => navigate('locacoes')}
            style={({ pressed }) => [styles.quick, pressed && styles.pressed]}
          >
            <Ionicons name="key" size={22} color={colors.primary} />
            <Text style={styles.quickText}>Locações</Text>
          </Pressable>
        ) : null}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Alertas"
          hitSlop={6}
          onPress={() => navigate('alertas')}
          style={({ pressed }) => [styles.quick, pressed && styles.pressed]}
        >
          <Ionicons name="notifications" size={22} color={colors.primary} />
          <Text style={styles.quickText}>Alertas</Text>
        </Pressable>
      </View>

      <Card>
        <View style={styles.rowBetween}>
          <View>
            <Text style={styles.sectionTitle}>Quilometragem</Text>
            <Text style={styles.muted}>Distância percorrida</Text>
          </View>
          <View style={styles.segment}>
            {PERIOD_OPTIONS.map((p) => (
              <Pressable
                key={p.key}
                accessibilityRole="button"
                accessibilityLabel={p.label}
                hitSlop={6}
                onPress={() => onChangeMileagePeriod(p.key)}
                style={[styles.segmentItem, mileagePeriod === p.key && styles.segmentActive]}
              >
                <Text
                  style={[
                    styles.segmentText,
                    mileagePeriod === p.key && styles.segmentTextActive,
                  ]}
                >
                  {p.label}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>

        {mileageLoading && !mileage ? (
          <View style={styles.mileageLoader}>
            <ActivityIndicator size="small" color={colors.primary} />
          </View>
        ) : (
          <>
            <Text style={styles.km}>
              {formatKmBR(mileage?.total_km ?? 0, (mileage?.total_km ?? 0) < 10 ? 1 : 0).replace(' km', '')}{' '}
              <Text style={styles.kmUnit}>km</Text>
            </Text>
            {buckets.length > 0 ? (
              <View pointerEvents="none" style={styles.chart}>
                {buckets.map((b, i) => {
                  const barH = b.km > 0 ? Math.max(10, Math.round((b.km / maxKm) * 92)) : 6;
                  return (
                    <View key={`${b.label}-${i}`} style={styles.barWrap}>
                      <View
                        style={[
                          styles.bar,
                          { height: barH },
                          i === peakIdx && b.km > 0 && styles.barHot,
                        ]}
                      />
                      <Text style={styles.barLabel}>{b.label}</Text>
                    </View>
                  );
                })}
              </View>
            ) : (
              <Text style={styles.muted}>Sem deslocamentos registrados neste período.</Text>
            )}
          </>
        )}
      </Card>

      <View style={styles.rowBetween}>
        <Text style={styles.sectionTitle}>Meus veículos</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Ver todos os veículos"
          hitSlop={10}
          onPress={() => navigate('veiculos')}
          style={styles.linkBtn}
        >
          <Text style={styles.link}>Ver todos &gt;</Text>
        </Pressable>
      </View>

      {loading && vehicles.length === 0 ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={styles.muted}>Carregando veículos...</Text>
        </View>
      ) : (
        <View style={{ gap: 12 }}>
          {filtered.map((v) => (
            <VehicleRow key={v.id} vehicle={v} onPress={() => openVehicle(v)} />
          ))}
          {filtered.length === 0 ? (
            <Card>
              <Text style={styles.muted}>
                {query.trim()
                  ? `Nenhum veículo encontrado para "${query.trim()}".`
                  : 'Nenhum veículo vinculado à sua conta ainda.'}
              </Text>
            </Card>
          ) : null}
        </View>
      )}
    </ScrollView>
  );
}

function createStyles(colors: Palette) {
  return StyleSheet.create({
    content: { padding: 16, paddingBottom: LIST_BOTTOM_PADDING, gap: 16 },
    topRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    hello: { color: colors.muted, fontSize: 15 },
    name: { fontSize: 26, fontWeight: '900', color: colors.text, flexShrink: 1 },
    muted: { color: colors.muted, fontSize: 13.5, lineHeight: 19 },
    alertBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      backgroundColor: colors.primarySoft,
      borderWidth: 1,
      borderColor: colors.primary,
      borderRadius: 18,
      padding: 14,
      minHeight: MIN_TOUCH + 12,
    },
    testBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      backgroundColor: colors.amberSoft,
      borderWidth: 1,
      borderColor: colors.warnBorder,
      borderRadius: 18,
      padding: 14,
      minHeight: MIN_TOUCH + 12,
    },
    alertBannerTitle: { fontWeight: '900', color: colors.text, fontSize: 15 },
    search: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      backgroundColor: colors.input,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 16,
      paddingHorizontal: 14,
      minHeight: MIN_TOUCH + 6,
    },
    searchInput: { flex: 1, fontSize: 15.5, color: colors.text, paddingVertical: 12 },
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
    stat: { flexGrow: 1, flexBasis: '46%', minHeight: 104, justifyContent: 'center', gap: 2 },
    statRed: {
      backgroundColor: colors.primary,
      borderRadius: 20,
      padding: 16,
      borderWidth: 1,
      borderColor: colors.primary,
    },
    statLabel: { color: colors.muted, fontWeight: '700' },
    statLabelLight: { color: '#FFD9DC', fontWeight: '700' },
    statNumber: { fontSize: 34, fontWeight: '900', color: colors.text },
    statNumberLight: { fontSize: 34, fontWeight: '900', color: '#fff' },
    statSubLight: { color: '#FFE9EA', fontSize: 13.5 },
    quickRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
    quick: {
      flexGrow: 1,
      flexBasis: '30%',
      minHeight: MIN_TOUCH + 14,
      backgroundColor: colors.input,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 18,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 5,
      paddingVertical: 10,
      paddingHorizontal: 8,
    },
    quickText: { fontWeight: '800', color: colors.text, textAlign: 'center' },
    rowBetween: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
      flexWrap: 'wrap',
    },
    sectionTitle: { fontSize: 19, fontWeight: '900', color: colors.text },
    segment: { flexDirection: 'row', backgroundColor: colors.graySoft, borderRadius: 999, padding: 4 },
    segmentItem: { minHeight: MIN_TOUCH - 8, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 999 },
    segmentActive: { backgroundColor: colors.primary },
    segmentText: { fontWeight: '700', color: colors.muted },
    segmentTextActive: { color: colors.onPrimary },
    km: { fontSize: 38, fontWeight: '900', color: colors.text, marginTop: 10 },
    kmUnit: { fontSize: 18, color: colors.muted },
    mileageLoader: { paddingVertical: 32, alignItems: 'center', justifyContent: 'center' },
    chart: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, marginTop: 12, minHeight: 118 },
    barWrap: { flex: 1, alignItems: 'center', gap: 6 },
    bar: { width: '76%', borderRadius: 8, backgroundColor: colors.chartBar },
    barHot: { backgroundColor: colors.primary },
    barLabel: { fontSize: 11.5, color: colors.muted },
    linkBtn: { minHeight: MIN_TOUCH, justifyContent: 'center', paddingHorizontal: 6 },
    link: { color: colors.primary, fontWeight: '800' },
    center: { paddingVertical: 30, alignItems: 'center', gap: 10 },
    pressed: { opacity: 0.75 },
  });
}
