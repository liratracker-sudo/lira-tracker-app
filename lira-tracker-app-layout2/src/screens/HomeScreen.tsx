
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Palette } from '../theme/theme';
import { useTheme } from '../theme/ThemeContext';
import { LIST_BOTTOM_PADDING, MIN_TOUCH } from '../theme/theme';
import { account, vehicles } from '../data/mock';
import { ScreenName, Vehicle } from '../data/types';
import { Card, IconButton, VehicleRow } from '../components/ui';

export function HomeScreen({ navigate, openVehicle }: {
  navigate: (s: ScreenName) => void; openVehicle: (v: Vehicle) => void;
}) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [query, setQuery] = useState('');
  const [period, setPeriod] = useState<'Hoje' | 'Semana' | 'Mês'>('Semana');
  const counts = useMemo(() => ({
    total: vehicles.length,
    andando: vehicles.filter((v) => v.status === 'andando').length,
    parado: vehicles.filter((v) => v.status === 'parado').length,
    desligado: vehicles.filter((v) => v.status === 'desligado').length,
  }), []);
  const filtered = vehicles.filter((v) =>
    `${v.model} ${v.plate} ${v.address}`.toLowerCase().includes(query.trim().toLowerCase()));
  const bars = period === 'Hoje' ? [30, 45, 38, 62, 54, 40, 28] : period === 'Semana' ? [42, 35, 58, 92, 64, 38, 22] : [55, 70, 48, 82, 66, 90, 74];

  return (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
      <View style={styles.topRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.hello}>Bom dia,</Text>
          <Text style={styles.name}>{account.userName}</Text>
          <Text style={styles.muted}>● Minha Frota</Text>
        </View>
        <IconButton icon="notifications" label="Alertas" badge onPress={() => navigate('alertas')} />
        <IconButton icon="options" label="Ajustes" onPress={() => navigate('ajustes')} />
      </View>

      <View style={styles.search}>
        <Ionicons name="search" size={20} color={colors.muted} />
        <TextInput style={styles.searchInput} placeholder="Buscar veículo, placa ou endereço..."
          placeholderTextColor={colors.muted} value={query} onChangeText={setQuery}
          accessibilityLabel="Buscar veículo, placa ou endereço" returnKeyType="search" />
      </View>

      <View style={styles.grid}>
        <Card style={styles.stat}><Text style={styles.statLabel}>Veículos</Text><Text style={styles.statNumber}>{counts.total}</Text><Text style={styles.muted}>Total na frota</Text></Card>
        <Pressable accessibilityRole="button" accessibilityLabel="Em movimento" hitSlop={4}
          onPress={() => navigate('veiculos')} style={({ pressed }) => [styles.stat, styles.statRed, pressed && styles.pressed]}>
          <Text style={styles.statLabelLight}>Em movimento</Text><Text style={styles.statNumberLight}>{counts.andando}</Text><Text style={styles.statSubLight}>Andando agora</Text>
        </Pressable>
        <Card style={styles.stat}><Text style={styles.statLabel}>Parados</Text><Text style={styles.statNumber}>{counts.parado}</Text><Text style={styles.muted}>Em espera</Text></Card>
        <Card style={styles.stat}><Text style={styles.statLabel}>Desligados</Text><Text style={styles.statNumber}>{counts.desligado}</Text><Text style={styles.muted}>Sem atividade</Text></Card>
      </View>

      <View style={styles.quickRow}>
        <Pressable accessibilityRole="button" accessibilityLabel="Manutenção" hitSlop={6} onPress={() => navigate('manutencao')}
          style={({ pressed }) => [styles.quick, pressed && styles.pressed]}>
          <Ionicons name="construct" size={22} color={colors.primary} /><Text style={styles.quickText}>Manutenção</Text>
        </Pressable>
        {account.rentalsEnabled ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Locações" hitSlop={6} onPress={() => navigate('locacoes')}
            style={({ pressed }) => [styles.quick, pressed && styles.pressed]}>
            <Ionicons name="key" size={22} color={colors.primary} /><Text style={styles.quickText}>Locações</Text>
          </Pressable>
        ) : null}
        <Pressable accessibilityRole="button" accessibilityLabel="Alertas" hitSlop={6} onPress={() => navigate('alertas')}
          style={({ pressed }) => [styles.quick, pressed && styles.pressed]}>
          <Ionicons name="notifications" size={22} color={colors.primary} /><Text style={styles.quickText}>Alertas</Text>
        </Pressable>
      </View>

      <Card>
        <View style={styles.rowBetween}>
          <View><Text style={styles.sectionTitle}>Quilometragem</Text><Text style={styles.muted}>Distância percorrida</Text></View>
          <View style={styles.segment}>
            {(['Hoje', 'Semana', 'Mês'] as const).map((p) => (
              <Pressable key={p} accessibilityRole="button" accessibilityLabel={p} hitSlop={6} onPress={() => setPeriod(p)}
                style={[styles.segmentItem, period === p && styles.segmentActive]}>
                <Text style={[styles.segmentText, period === p && styles.segmentTextActive]}>{p}</Text>
              </Pressable>
            ))}
          </View>
        </View>
        <Text style={styles.km}>1.284 <Text style={styles.kmUnit}>km</Text></Text>
        <View pointerEvents="none" style={styles.chart}>
          {bars.map((h, i) => (
            <View key={i} style={styles.barWrap}>
              <View style={[styles.bar, { height: h }, i === 3 && styles.barHot]} />
              <Text style={styles.barLabel}>{['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'][i]}</Text>
            </View>
          ))}
        </View>
      </Card>

      <View style={styles.rowBetween}>
        <Text style={styles.sectionTitle}>Meus veículos</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Ver todos os veículos" hitSlop={10}
          onPress={() => navigate('veiculos')} style={styles.linkBtn}>
          <Text style={styles.link}>Ver todos ›</Text>
        </Pressable>
      </View>
      <View style={{ gap: 12 }}>
        {filtered.map((v) => <VehicleRow key={v.id} vehicle={v} onPress={() => openVehicle(v)} />)}
        {filtered.length === 0 ? <Text style={styles.muted}>Nenhum veículo encontrado para “{query}”.</Text> : null}
      </View>
    </ScrollView>
  );
}

function createStyles(colors: Palette) {
  return StyleSheet.create({
  content: { padding: 16, paddingBottom: LIST_BOTTOM_PADDING, gap: 16 },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  hello: { color: colors.muted, fontSize: 15 },
  name: { fontSize: 26, fontWeight: '900', color: colors.text },
  muted: { color: colors.muted, fontSize: 13.5, lineHeight: 19 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.input, borderWidth: 1,
    borderColor: colors.border, borderRadius: 16, paddingHorizontal: 14, minHeight: MIN_TOUCH + 6 },
  searchInput: { flex: 1, fontSize: 15.5, color: colors.text, paddingVertical: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  stat: { flexGrow: 1, flexBasis: '46%', minHeight: 104, justifyContent: 'center', gap: 2 },
  statRed: { backgroundColor: colors.primary, borderRadius: 20, padding: 16, borderWidth: 1, borderColor: colors.primary },
  statLabel: { color: colors.muted, fontWeight: '700' },
  statLabelLight: { color: '#FFD9DC', fontWeight: '700' },
  statNumber: { fontSize: 34, fontWeight: '900', color: colors.text },
  statNumberLight: { fontSize: 34, fontWeight: '900', color: '#fff' },
  statSubLight: { color: '#FFE9EA', fontSize: 13.5 },
  quickRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  quick: { flexGrow: 1, flexBasis: '30%', minHeight: MIN_TOUCH + 14, backgroundColor: colors.input, borderWidth: 1,
    borderColor: colors.border, borderRadius: 18, alignItems: 'center', justifyContent: 'center', gap: 5, paddingVertical: 10 },
  quickText: { fontWeight: '800', color: colors.text },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' },
  sectionTitle: { fontSize: 19, fontWeight: '900', color: colors.text },
  segment: { flexDirection: 'row', backgroundColor: colors.graySoft, borderRadius: 999, padding: 4 },
  segmentItem: { minHeight: MIN_TOUCH - 8, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 999 },
  segmentActive: { backgroundColor: colors.primary },
  segmentText: { fontWeight: '700', color: colors.muted },
  segmentTextActive: { color: colors.onPrimary },
  km: { fontSize: 38, fontWeight: '900', color: colors.text, marginTop: 10 },
  kmUnit: { fontSize: 18, color: colors.muted },
  chart: { flexDirection: 'row', alignItems: 'flex-end', gap: 10, marginTop: 12, minHeight: 118 },
  barWrap: { flex: 1, alignItems: 'center', gap: 6 },
  bar: { width: '78%', borderRadius: 8, backgroundColor: colors.chartBar },
  barHot: { backgroundColor: colors.primary },
  barLabel: { fontSize: 12, color: colors.muted },
  linkBtn: { minHeight: MIN_TOUCH, justifyContent: 'center', paddingHorizontal: 6 },
  link: { color: colors.primary, fontWeight: '800' },
  pressed: { opacity: 0.75 },
  });
}
