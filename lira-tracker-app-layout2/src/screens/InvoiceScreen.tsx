
import React from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useMemo } from 'react';
import { Palette } from '../theme/theme';
import { useTheme } from '../theme/ThemeContext';
import { LIST_BOTTOM_PADDING, MIN_TOUCH } from '../theme/theme';
import { invoiceMock } from '../data/mock';
import { Card, GhostButton, PrimaryButton, ScreenHeader } from '../components/ui';

/** Fatura. ATENÇÃO: valores/Pix aqui são MOCK de demonstração.
 *  Em produção: somente faturas reais do financeiro; sem Pix real,
 *  não mostrar Pix nem botão de pagar inventado. */
export function InvoiceScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const demo = (label: string) => Alert.alert(label, 'Demonstração com dados fictícios. Nenhuma cobrança foi gerada.');
  return (
    <View style={{ flex: 1 }}>
      <ScreenHeader title="Fatura" subtitle="Acompanhe e pague seu plano" />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.openCard}>
          <Text style={styles.openLabel}>Fatura em aberto (exemplo)</Text>
          <Text style={styles.amount}>{invoiceMock.amount}</Text>
          <View style={styles.rowBetween}>
            <Text style={styles.openSub}>Plano: {invoiceMock.plan}</Text>
            <Text style={styles.openSub}>Vencimento: {invoiceMock.due}</Text>
          </View>
        </View>
        <PrimaryButton label="Pagar com Pix" icon="qr-code" onPress={() => demo('Pagar com Pix')} />
        <Card>
          <Text style={styles.sectionTitle}>Pix copia e cola (exemplo)</Text>
          <Text style={styles.pix} selectable>{invoiceMock.pixCopyPaste}</Text>
          <GhostButton label="Copiar código" icon="copy" onPress={() => demo('Copiar código')} />
        </Card>
        <Text style={styles.sectionTitle}>Faturas anteriores</Text>
        <View style={{ gap: 12 }}>
          {invoiceMock.previous.map((f) => (
            <Card key={f.id} style={styles.prevRow}>
              <Ionicons name="checkmark-circle" size={26} color={colors.green} />
              <View style={{ flex: 1 }}>
                <Text style={styles.prevLabel}>{f.label}</Text>
                <Text style={styles.muted}>{f.paidAt} • Pago</Text>
              </View>
              <Text style={styles.prevAmount}>{f.amount}</Text>
              <Pressable accessibilityRole="button" accessibilityLabel={`Segunda via de ${f.label}`} hitSlop={8}
                onPress={() => demo('2ª via')} style={({ pressed }) => [styles.secondCopy, pressed && styles.pressed]}>
                <Text style={styles.secondCopyText}>2ª via</Text>
              </Pressable>
            </Card>
          ))}
        </View>
        <GhostButton label="Precisa de ajuda com a fatura?" icon="headset" onPress={() => demo('Suporte')} />
      </ScrollView>
    </View>
  );
}
function createStyles(colors: Palette) {
  return StyleSheet.create({
  content: { padding: 16, paddingTop: 6, paddingBottom: LIST_BOTTOM_PADDING, gap: 16 },
  openCard: { backgroundColor: colors.primary, borderRadius: 24, padding: 22, gap: 8 },
  openLabel: { color: '#FFD9DC', fontWeight: '700' },
  amount: { color: '#fff', fontSize: 44, fontWeight: '900' },
  openSub: { color: '#FFE9EA', fontWeight: '700' },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' },
  sectionTitle: { fontSize: 18, fontWeight: '900', color: colors.text },
  pix: { color: colors.muted, fontSize: 13, lineHeight: 19, marginVertical: 10 },
  muted: { color: colors.muted, fontSize: 13.5 },
  prevRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  prevLabel: { fontWeight: '800', color: colors.text, fontSize: 15.5 },
  prevAmount: { fontWeight: '900', color: colors.text },
  secondCopy: { minHeight: MIN_TOUCH, minWidth: 64, borderRadius: 12, borderWidth: 1, borderColor: colors.border,
    alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10 },
  secondCopyText: { color: colors.primary, fontWeight: '800' },
  pressed: { opacity: 0.75 },
  });
}
