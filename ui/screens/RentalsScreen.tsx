import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../contexts/AuthContext';
import { RentalItem, api } from '../../services/api';
import { Palette, LIST_BOTTOM_PADDING, MIN_TOUCH } from '../theme/theme';
import { useTheme } from '../theme/ThemeContext';
import { ScreenName } from '../types';
import { formatCurrencyBRL } from '../adapters';
import { Card, ErrorBanner, GhostButton, PrimaryButton, ScreenHeader } from '../components/ui';

/**
 * Locações: acessível apenas quando a conta tem locação habilitada no painel.
 * Dados vêm da API real; o app não cria locação nem cobra diária/caução.
 */
export function RentalsScreen({
  navigate,
  onViewVehicleOnMap,
}: {
  navigate: (s: ScreenName) => void;
  onViewVehicleOnMap: (vehicleId: string | null | undefined) => void;
}) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { token } = useAuth();

  const [filter, setFilter] = useState<'todas' | 'emdia' | 'atrasadas'>('todas');
  const [rentals, setRentals] = useState<RentalItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedRental, setSelectedRental] = useState<RentalItem | null>(null);

  const load = useCallback(
    async (isRefresh = false) => {
      if (!token) return;
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        const list = await api.getRentals(token, 'active');
        setRentals(list);
      } catch (err: any) {
        setError(err?.message || 'Não foi possível carregar as locações.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [token]
  );

  useEffect(() => {
    void load();
  }, [load]);

  const lateCount = rentals.filter((r) => r.late).length;
  const filtered = rentals.filter(
    (r) => filter === 'todas' || (filter === 'atrasadas' ? r.late : !r.late)
  );

  return (
    <View style={{ flex: 1 }}>
      <ScreenHeader
        title="Locações"
        subtitle="Minhas locações ativas"
        onBack={() => navigate('inicio')}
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

        <Card>
          <View style={styles.rowBetween}>
            <View>
              <Text style={styles.muted}>Veículos locados</Text>
              <Text style={styles.big}>{rentals.length}</Text>
              <Text style={styles.muted}>Total em locação</Text>
            </View>
            <View>
              <Text style={[styles.summary, { color: colors.green }]}>
                ● Em dia: {rentals.length - lateCount}
              </Text>
              <Text style={[styles.summary, { color: colors.primary }]}>
                ● Atrasadas: {lateCount}
              </Text>
            </View>
          </View>
        </Card>

        <View style={styles.filters}>
          {(
            [
              ['todas', 'Todas'],
              ['emdia', 'Em dia'],
              ['atrasadas', 'Atrasadas'],
            ] as const
          ).map(([key, label]) => (
            <Pressable
              key={key}
              accessibilityRole="button"
              accessibilityLabel={label}
              hitSlop={6}
              accessibilityState={{ selected: filter === key }}
              onPress={() => setFilter(key)}
              style={({ pressed }) => [
                styles.chip,
                filter === key && styles.chipActive,
                pressed && styles.pressed,
              ]}
            >
              <Text style={[styles.chipText, filter === key && styles.chipTextActive]}>
                {label}
              </Text>
            </Pressable>
          ))}
        </View>

        {loading && rentals.length === 0 ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" color={colors.primary} />
            <Text style={styles.muted}>Carregando locações...</Text>
          </View>
        ) : (
          <View style={{ gap: 12 }}>
            {filtered.map((r) => (
              <Card key={String(r.id)} style={{ gap: 8 }}>
                <View style={styles.rowBetween}>
                  <Text style={styles.vehicle}>
                    {r.vehicle_model || r.plate}
                  </Text>
                  <Text
                    style={[
                      styles.status,
                      r.late ? { color: colors.primary } : { color: colors.green },
                    ]}
                  >
                    {r.late ? 'Atrasada' : 'Em dia'}
                  </Text>
                </View>
                <Text style={styles.muted}>
                  {r.plate}
                  {typeof r.daily_rate === 'number' && r.daily_rate > 0
                    ? ` · ${formatCurrencyBRL(r.daily_rate)}/dia`
                    : ''}
                </Text>
                <Text style={styles.client}>
                  <Ionicons name="person" size={15} color={colors.primary} /> {r.renter_name}
                </Text>
                <View style={styles.period}>
                  <Text style={styles.muted}>Retirada: {r.pickup_label || r.started_at_formatted}</Text>
                  <Text style={styles.muted}>
                    Devolução: {r.dropoff_label || r.expected_end_at_formatted}
                  </Text>
                </View>
                <Text style={[styles.days, r.late && { color: colors.primary }]}>
                  <Ionicons
                    name="time"
                    size={15}
                    color={r.late ? colors.primary : colors.green}
                  />{' '}
                  {r.days_label}
                </Text>
                <View style={styles.actions}>
                  <View style={{ flex: 1 }}>
                    <GhostButton
                      label="Ver no mapa"
                      icon="location"
                      onPress={() => onViewVehicleOnMap(r.vehicle_id ? String(r.vehicle_id) : null)}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <PrimaryButton
                      label="Detalhes"
                      onPress={() => setSelectedRental(r)}
                    />
                  </View>
                </View>
              </Card>
            ))}
            {filtered.length === 0 && !error ? (
              <Card>
                <Text style={styles.muted}>
                  {rentals.length === 0
                    ? 'Nenhuma locação ativa no momento.'
                    : 'Nenhuma locação neste filtro.'}
                </Text>
              </Card>
            ) : null}
          </View>
        )}
      </ScrollView>

      <Modal
        visible={selectedRental !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedRental(null)}
      >
        <View style={styles.modalRoot}>
          <Pressable
            accessibilityLabel="Fechar detalhes"
            style={styles.backdrop}
            onPress={() => setSelectedRental(null)}
          />
          {selectedRental ? (
            <View style={styles.modalCard}>
              <Text style={styles.modalTitle}>
                {selectedRental.vehicle_model || selectedRental.plate}
              </Text>
              <Text style={styles.muted}>Placa: {selectedRental.plate}</Text>
              <Text style={styles.muted}>Locatário: {selectedRental.renter_name}</Text>
              <Text style={styles.muted}>
                Retirada: {selectedRental.pickup_label || selectedRental.started_at_formatted}
              </Text>
              <Text style={styles.muted}>
                Devolução: {selectedRental.dropoff_label || selectedRental.expected_end_at_formatted}
              </Text>
              <Text style={[styles.days, selectedRental.late && { color: colors.primary }]}>
                {selectedRental.days_label}
              </Text>
              {typeof selectedRental.daily_rate === 'number' && selectedRental.daily_rate > 0 ? (
                <Text style={styles.muted}>
                  Diária: {formatCurrencyBRL(selectedRental.daily_rate)}
                </Text>
              ) : null}
              {typeof selectedRental.deposit_amount === 'number' && selectedRental.deposit_amount > 0 ? (
                <Text style={styles.muted}>
                  Caução: {formatCurrencyBRL(selectedRental.deposit_amount)}
                </Text>
              ) : null}
              {selectedRental.notes ? (
                <Text style={styles.muted}>Observações: {selectedRental.notes}</Text>
              ) : null}
              <PrimaryButton label="Fechar" onPress={() => setSelectedRental(null)} />
            </View>
          ) : null}
        </View>
      </Modal>
    </View>
  );
}

function createStyles(colors: Palette) {
  return StyleSheet.create({
    content: { padding: 16, paddingTop: 6, paddingBottom: LIST_BOTTOM_PADDING, gap: 14 },
    center: { paddingVertical: 30, alignItems: 'center', gap: 10 },
    rowBetween: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      gap: 10,
      flexWrap: 'wrap',
    },
    muted: { color: colors.muted, fontSize: 13.5, lineHeight: 19 },
    big: { fontSize: 36, fontWeight: '900', color: colors.text },
    summary: { fontWeight: '800', fontSize: 15, marginVertical: 3 },
    filters: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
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
    vehicle: { fontSize: 17, fontWeight: '900', color: colors.text, flexShrink: 1 },
    status: { fontWeight: '900' },
    client: { fontWeight: '700', color: colors.text },
    period: { backgroundColor: colors.roseBg, borderRadius: 14, padding: 12, gap: 4 },
    days: { fontWeight: '900', color: colors.green },
    actions: { flexDirection: 'row', gap: 12 },
    pressed: { opacity: 0.75 },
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
      gap: 10,
      zIndex: 2,
      elevation: 6,
      borderWidth: 1,
      borderColor: colors.border,
    },
    modalTitle: { fontSize: 21, fontWeight: '900', color: colors.text },
  });
}
