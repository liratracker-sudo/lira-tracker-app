
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useMemo } from 'react';
import { Palette } from '../theme/theme';
import { useTheme } from '../theme/ThemeContext';
import { LIST_BOTTOM_PADDING, MIN_TOUCH } from '../theme/theme';
import { vehicles } from '../data/mock';
import { ScreenName, Vehicle, VehicleStatus } from '../data/types';
import { IconButton, ScreenHeader, VehicleRow } from '../components/ui';

type Filter = 'todos' | VehicleStatus;
const FILTERS: { key: Filter; label: string }[] = [
  { key: 'todos', label: 'Todos' }, { key: 'andando', label: 'Andando' },
  { key: 'parado', label: 'Parados' }, { key: 'desligado', label: 'Desligados' },
];

export function VehiclesScreen({ navigate, openVehicle }: {
  navigate: (s: ScreenName) => void; openVehicle: (v: Vehicle) => void;
}) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('todos');
  const filtered = vehicles.filter((v) =>
    (filter === 'todos' || v.status === filter) &&
    `${v.model} ${v.plate} ${v.address}`.toLowerCase().includes(query.trim().toLowerCase()));

  return (
    <View style={{ flex: 1 }}>
      <ScreenHeader title="Veículos" subtitle={`${vehicles.length} veículos na frota`}
        right={<IconButton icon="notifications" label="Alertas" badge onPress={() => navigate('alertas')} />} />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={styles.search}>
          <Ionicons name="search" size={20} color={colors.muted} />
          <TextInput style={styles.searchInput} placeholder="Buscar veículo, placa ou modelo..."
            placeholderTextColor={colors.muted} value={query} onChangeText={setQuery}
            accessibilityLabel="Buscar veículo, placa ou modelo" returnKeyType="search" />
        </View>
        {/* Filtros: rolagem horizontal DENTRO da vertical, com nestedScrollEnabled.
            Os chips têm altura de toque confortável e não ficam sob overlay. */}
        <ScrollView horizontal nestedScrollEnabled showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filters}>
          {FILTERS.map((f) => {
            const count = f.key === 'todos' ? vehicles.length : vehicles.filter((v) => v.status === f.key).length;
            const active = filter === f.key;
            return (
              <Pressable key={f.key} accessibilityRole="button" accessibilityLabel={`${f.label}, ${count}`}
                accessibilityState={{ selected: active }} hitSlop={6} onPress={() => setFilter(f.key)}
                style={({ pressed }) => [styles.chip, active && styles.chipActive, pressed && styles.pressed]}>
                <Text style={[styles.chipText, active && styles.chipTextActive]}>{f.label}  {count}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
        <View style={{ gap: 12 }}>
          {filtered.map((v) => <VehicleRow key={v.id} vehicle={v} onPress={() => openVehicle(v)} />)}
          {filtered.length === 0 ? <Text style={styles.muted}>Nenhum veículo neste filtro/busca.</Text> : null}
        </View>
      </ScrollView>
    </View>
  );
}

function createStyles(colors: Palette) {
  return StyleSheet.create({
  content: { padding: 16, paddingTop: 6, paddingBottom: LIST_BOTTOM_PADDING, gap: 14 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.input, borderWidth: 1,
    borderColor: colors.border, borderRadius: 16, paddingHorizontal: 14, minHeight: MIN_TOUCH + 6 },
  searchInput: { flex: 1, fontSize: 15.5, color: colors.text, paddingVertical: 12 },
  filters: { gap: 10, paddingVertical: 2, paddingRight: 8 },
  chip: { minHeight: MIN_TOUCH, justifyContent: 'center', paddingHorizontal: 16, borderRadius: 999,
    backgroundColor: colors.input, borderWidth: 1, borderColor: colors.border },
  chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { fontWeight: '800', color: colors.text },
  chipTextActive: { color: colors.onPrimary },
  muted: { color: colors.muted, fontSize: 14 },
  pressed: { opacity: 0.75 },
  });
}
