
import React, { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useMemo } from 'react';
import { Palette } from '../theme/theme';
import { useTheme } from '../theme/ThemeContext';
import { LIST_BOTTOM_PADDING, MIN_TOUCH } from '../theme/theme';
import { rentals } from '../data/mock';
import { ScreenName } from '../data/types';
import { Card, GhostButton, PrimaryButton, ScreenHeader } from '../components/ui';

/** Locações: esta tela só é acessível quando a locação está habilitada
 *  para a conta no painel/API (ver account.rentalsEnabled e App.tsx).
 *  Dados vêm do painel; o app não cria locação nem cobra diária/caução. */
export function RentalsScreen({ navigate }: { navigate: (s: ScreenName) => void }) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [filter, setFilter] = useState<'todas' | 'emdia' | 'atrasadas'>('todas');
  const late = rentals.filter((r) => r.late).length;
  const filtered = rentals.filter((r) => filter === 'todas' || (filter === 'atrasadas' ? r.late : !r.late));
  return (
    <View style={{ flex: 1 }}>
      <ScreenHeader title="Locações" subtitle="Minhas locações ativas" onBack={() => navigate('inicio')} />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Card>
          <View style={styles.rowBetween}>
            <View><Text style={styles.muted}>Veículos locados</Text><Text style={styles.big}>{rentals.length}</Text><Text style={styles.muted}>Total em locação</Text></View>
            <View>
              <Text style={[styles.summary, { color: colors.green }]}>● Em dia: {rentals.length - late}</Text>
              <Text style={[styles.summary, { color: colors.primary }]}>● Atrasadas: {late}</Text>
            </View>
          </View>
        </Card>
        <View style={styles.filters}>
          {([['todas', 'Todas'], ['emdia', 'Em dia'], ['atrasadas', 'Atrasadas']] as const).map(([key, label]) => (
            <Pressable key={key} accessibilityRole="button" accessibilityLabel={label} hitSlop={6}
              accessibilityState={{ selected: filter === key }} onPress={() => setFilter(key)}
              style={({ pressed }) => [styles.chip, filter === key && styles.chipActive, pressed && styles.pressed]}>
              <Text style={[styles.chipText, filter === key && styles.chipTextActive]}>{label}</Text>
            </Pressable>
          ))}
        </View>
        <View style={{ gap: 12 }}>
          {filtered.map((r) => (
            <Card key={r.id} style={{ gap: 8 }}>
              <View style={styles.rowBetween}>
                <Text style={styles.vehicle}>{r.vehicle}</Text>
                <Text style={[styles.status, r.late ? { color: colors.primary } : { color: colors.green }]}>
                  {r.late ? 'Atrasada' : 'Em dia'}
                </Text>
              </View>
              <Text style={styles.muted}>{r.plate} • {r.dailyRate}</Text>
              <Text style={styles.client}><Ionicons name="person" size={15} color={colors.primary} /> {r.client}</Text>
              <View style={styles.period}>
                <Text style={styles.muted}>Retirada: {r.pickup}</Text>
                <Text style={styles.muted}>Devolução: {r.dropoff}</Text>
              </View>
              <Text style={[styles.days, r.late && { color: colors.primary }]}>
                <Ionicons name="time" size={15} color={r.late ? colors.primary : colors.green} /> {r.daysLabel}
              </Text>
              <View style={styles.actions}>
                <View style={{ flex: 1 }}><GhostButton label="Ver no mapa" icon="location" onPress={() => navigate('mapa')} /></View>
                <View style={{ flex: 1 }}>
                  <PrimaryButton label="Detalhes" onPress={() => Alert.alert('Detalhes da locação', 'Demonstração com dados fictícios.')} />
                </View>
              </View>
            </Card>
          ))}
          {filtered.length === 0 ? <Text style={styles.muted}>Nenhuma locação neste filtro.</Text> : null}
        </View>
      </ScrollView>
    </View>
  );
}
function createStyles(colors: Palette) {
  return StyleSheet.create({
  content: { padding: 16, paddingTop: 6, paddingBottom: LIST_BOTTOM_PADDING, gap: 14 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' },
  muted: { color: colors.muted, fontSize: 13.5, lineHeight: 19 },
  big: { fontSize: 36, fontWeight: '900', color: colors.text },
  summary: { fontWeight: '800', fontSize: 15, marginVertical: 3 },
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  chip: { minHeight: MIN_TOUCH, justifyContent: 'center', paddingHorizontal: 16, borderRadius: 999, backgroundColor: colors.input, borderWidth: 1, borderColor: colors.border },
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
  });
}
