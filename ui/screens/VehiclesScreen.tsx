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
import { Palette, LIST_BOTTOM_PADDING, MIN_TOUCH } from '../theme/theme';
import { useTheme } from '../theme/ThemeContext';
import { ScreenName, Vehicle, VehicleStatus } from '../types';
import { Card, ErrorBanner, IconButton, ScreenHeader, VehicleRow } from '../components/ui';

type Filter = 'todos' | VehicleStatus;
const FILTERS: { key: Filter; label: string }[] = [
  { key: 'todos', label: 'Todos' },
  { key: 'andando', label: 'Andando' },
  { key: 'parado', label: 'Parados' },
  { key: 'desligado', label: 'Desligados' },
];

export function VehiclesScreen({
  vehicles,
  loading,
  refreshing,
  error,
  onRefresh,
  unreadAlerts,
  navigate,
  openVehicle,
}: {
  vehicles: Vehicle[];
  loading: boolean;
  refreshing: boolean;
  error: string | null;
  onRefresh: () => void;
  unreadAlerts: number;
  navigate: (s: ScreenName) => void;
  openVehicle: (v: Vehicle) => void;
}) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('todos');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return vehicles.filter((v) => {
      const matchesFilter =
        filter === 'todos' ||
        (filter === 'desligado' ? v.offline || v.status === 'desligado' : !v.offline && v.status === filter);
      const matchesQuery = !q || `${v.model} ${v.plate} ${v.address}`.toLowerCase().includes(q);
      return matchesFilter && matchesQuery;
    });
  }, [vehicles, filter, query]);

  const countFor = (key: Filter) => {
    if (key === 'todos') return vehicles.length;
    if (key === 'desligado') return vehicles.filter((v) => v.offline || v.status === 'desligado').length;
    return vehicles.filter((v) => !v.offline && v.status === key).length;
  };

  return (
    <View style={{ flex: 1 }}>
      <ScreenHeader
        title="Veículos"
        subtitle={`${vehicles.length} ${vehicles.length === 1 ? 'veículo na frota' : 'veículos na frota'}`}
        right={
          <IconButton
            icon="notifications"
            label="Alertas"
            badge={unreadAlerts > 0}
            onPress={() => navigate('alertas')}
          />
        }
      />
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
        {error ? <ErrorBanner message={error} onRetry={onRefresh} /> : null}

        <View style={styles.search}>
          <Ionicons name="search" size={20} color={colors.muted} />
          <TextInput
            style={styles.searchInput}
            placeholder="Buscar veículo, placa ou modelo..."
            placeholderTextColor={colors.muted}
            value={query}
            onChangeText={setQuery}
            accessibilityLabel="Buscar veículo, placa ou modelo"
            returnKeyType="search"
          />
        </View>

        <ScrollView
          horizontal
          nestedScrollEnabled
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filters}
        >
          {FILTERS.map((f) => {
            const count = countFor(f.key);
            const active = filter === f.key;
            return (
              <Pressable
                key={f.key}
                accessibilityRole="button"
                accessibilityLabel={`${f.label}, ${count}`}
                accessibilityState={{ selected: active }}
                hitSlop={6}
                onPress={() => setFilter(f.key)}
                style={({ pressed }) => [
                  styles.chip,
                  active && styles.chipActive,
                  pressed && styles.pressed,
                ]}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>
                  {f.label}  {count}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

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
                  {vehicles.length === 0
                    ? 'Nenhum veículo vinculado à sua conta.'
                    : 'Nenhum veículo neste filtro/busca.'}
                </Text>
              </Card>
            ) : null}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

function createStyles(colors: Palette) {
  return StyleSheet.create({
    content: { padding: 16, paddingTop: 6, paddingBottom: LIST_BOTTOM_PADDING, gap: 14 },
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
    filters: { gap: 10, paddingVertical: 2, paddingRight: 8 },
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
    muted: { color: colors.muted, fontSize: 14 },
    center: { paddingVertical: 30, alignItems: 'center', gap: 10 },
    pressed: { opacity: 0.75 },
  });
}
