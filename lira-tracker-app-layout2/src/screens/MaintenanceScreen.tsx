
import React from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useMemo } from 'react';
import { Palette } from '../theme/theme';
import { useTheme } from '../theme/ThemeContext';
import { LIST_BOTTOM_PADDING } from '../theme/theme';
import { maintenance, vehicles } from '../data/mock';
import { ScreenName } from '../data/types';
import { Card, PrimaryButton, ScreenHeader } from '../components/ui';

/** Manutenção periódica (óleo, correia, relação...).
 *  Em produção, reutilizar registros/tipos/intervalos que já existem;
 *  sem km confiável, mostrar "sem registro" em vez de inventar número. */
export function MaintenanceScreen({ navigate }: { navigate: (s: ScreenName) => void }) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const vehicle = vehicles[0];
  const currentKm = maintenance[0]?.currentKm ?? 0;
  const soon = maintenance.filter((m) => m.nextKm - currentKm <= 1000);
  return (
    <View style={{ flex: 1 }}>
      <ScreenHeader title="Manutenção" subtitle="Acompanhe revisões e trocas" onBack={() => navigate('veiculos')} />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {soon.length > 0 ? (
          <View style={styles.warning}>
            <Ionicons name="notifications" size={24} color={colors.amber} />
            <View style={{ flex: 1 }}>
              <Text style={styles.warningTitle}>{soon.length} manutenção se aproximando</Text>
              <Text style={styles.muted}>{soon[0].name} do {vehicle.model} em {Math.max(0, soon[0].nextKm - currentKm).toLocaleString('pt-BR')} km</Text>
            </View>
          </View>
        ) : null}

        <Card style={styles.vehicleCard}>
          <View style={styles.vehicleIcon}><Ionicons name="car-sport" size={30} color={colors.primary} /></View>
          <View style={{ flex: 1 }}>
            <Text style={styles.vehicleModel}>{vehicle.model}</Text>
            <Text style={styles.muted}>{vehicle.plate} • {vehicle.type}</Text>
            <Text style={styles.km}>{currentKm.toLocaleString('pt-BR')} km</Text>
            <Text style={styles.muted}>Quilometragem atual</Text>
          </View>
        </Card>

        <Text style={styles.sectionTitle}>Manutenções periódicas</Text>
        <View style={{ gap: 12 }}>
          {maintenance.map((m) => {
            const remaining = m.nextKm - currentKm;
            const progress = Math.min(1, Math.max(0, (currentKm - m.doneAtKm) / m.everyKm));
            const overdue = remaining < 0;
            const near = !overdue && remaining <= 1000;
            return (
              <Card key={m.id} style={near || overdue ? styles.cardWarn : undefined}>
                <View style={styles.rowBetween}>
                  <Text style={styles.itemTitle}>{m.name}</Text>
                  <Text style={[styles.remaining, overdue && { color: colors.primary }, near && { color: colors.amber }]}>
                    {overdue ? `Vencida há ${Math.abs(remaining).toLocaleString('pt-BR')} km` : `Faltam ${remaining.toLocaleString('pt-BR')} km`}
                  </Text>
                </View>
                <Text style={styles.muted}>A cada {m.everyKm.toLocaleString('pt-BR')} km • feita aos {m.doneAtKm.toLocaleString('pt-BR')} km • próxima: {m.nextKm.toLocaleString('pt-BR')} km</Text>
                <View pointerEvents="none" style={styles.track}>
                  <View style={[styles.fill, { width: `${Math.round(progress * 100)}%` },
                    overdue && { backgroundColor: colors.primary }, near && { backgroundColor: '#F2B705' }]} />
                </View>
              </Card>
            );
          })}
        </View>

        <PrimaryButton label="Adicionar manutenção" icon="add"
          onPress={() => Alert.alert('Adicionar manutenção', 'Demonstração. Em produção, usa o cadastro que já existe no app.')} />

        <Text style={styles.sectionTitle}>Histórico de manutenções</Text>
        <Card style={{ gap: 12 }}>
          {[
            { label: 'Troca de óleo', detail: '12/05 • 38.260 km', amount: 'R$ 280,00' },
            { label: 'Revisão geral', detail: '28/04 • 36.120 km', amount: 'R$ 450,00' },
            { label: 'Rodízio de pneus', detail: '10/04 • 33.500 km', amount: 'R$ 120,00' },
          ].map((h) => (
            <View key={h.label} style={styles.historyRow}>
              <Ionicons name="checkmark-circle" size={24} color={colors.green} />
              <View style={{ flex: 1 }}><Text style={styles.itemTitle}>{h.label}</Text><Text style={styles.muted}>{h.detail} • Concluída</Text></View>
              <Text style={styles.amount}>{h.amount}</Text>
            </View>
          ))}
        </Card>
      </ScrollView>
    </View>
  );
}
function createStyles(colors: Palette) {
  return StyleSheet.create({
  content: { padding: 16, paddingTop: 6, paddingBottom: LIST_BOTTOM_PADDING, gap: 16 },
  warning: { flexDirection: 'row', gap: 12, alignItems: 'center', backgroundColor: colors.amberSoft, borderRadius: 18, padding: 16 },
  warningTitle: { fontWeight: '900', color: colors.text },
  muted: { color: colors.muted, fontSize: 13.5, lineHeight: 19 },
  vehicleCard: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  vehicleIcon: { width: 64, height: 64, borderRadius: 16, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  vehicleModel: { fontSize: 17, fontWeight: '900', color: colors.text },
  km: { fontSize: 20, fontWeight: '900', color: colors.text, marginTop: 4 },
  sectionTitle: { fontSize: 18, fontWeight: '900', color: colors.text },
  cardWarn: { backgroundColor: colors.warnBg, borderColor: colors.warnBorder },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', marginBottom: 4 },
  itemTitle: { fontWeight: '800', color: colors.text, fontSize: 15.5, flexShrink: 1 },
  remaining: { fontWeight: '900', color: colors.green },
  track: { height: 8, borderRadius: 4, backgroundColor: colors.graySoft, marginTop: 10, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4, backgroundColor: colors.green },
  historyRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  amount: { fontWeight: '900', color: colors.text },
  });
}
