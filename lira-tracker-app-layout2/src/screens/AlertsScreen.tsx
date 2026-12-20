
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useMemo } from 'react';
import { Palette } from '../theme/theme';
import { useTheme } from '../theme/ThemeContext';
import { LIST_BOTTOM_PADDING, MIN_TOUCH } from '../theme/theme';
import { alerts } from '../data/mock';
import { ScreenName } from '../data/types';
import { Card, ScreenHeader } from '../components/ui';

const ICONS: Record<string, string> = { velocidade: 'speedometer', cerca: 'scan', ignicao: 'key', bateria: 'battery-half', risco: 'warning' };

export function AlertsScreen({ navigate }: { navigate: (s: ScreenName) => void }) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [period, setPeriod] = useState<'Hoje' | 'Semana'>('Hoje');
  return (
    <View style={{ flex: 1 }}>
      <ScreenHeader title="Alertas" subtitle="Histórico de eventos" onBack={() => navigate('inicio')} />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.segment}>
          {(['Hoje', 'Semana'] as const).map((p) => (
            <Pressable key={p} accessibilityRole="button" accessibilityLabel={p} hitSlop={6} onPress={() => setPeriod(p)}
              style={[styles.segmentItem, period === p && styles.segmentActive]}>
              <Text style={[styles.segmentText, period === p && styles.segmentTextActive]}>{p}</Text>
            </Pressable>
          ))}
        </View>
        <View style={{ gap: 12 }}>
          {alerts.map((a) => (
            <Card key={a.id} style={styles.row}>
              <View style={[styles.iconBox, a.level === 'critico' && styles.iconCritico, a.level === 'atencao' && styles.iconAtencao]}>
                <Ionicons name={(ICONS[a.kind] ?? 'notifications') as never} size={24}
                  color={a.level === 'ok' ? colors.green : a.level === 'atencao' ? colors.amber : colors.primary} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <View style={styles.rowBetween}>
                  <Text style={styles.title}>{a.title}</Text>
                  <Text style={styles.muted}>{a.time}</Text>
                </View>
                <Text style={styles.muted}>{a.vehicle}</Text>
                <Text style={styles.muted}>{a.address}</Text>
                <Text style={[styles.detail, a.level === 'critico' && { color: colors.primary }]}>{a.detail}</Text>
              </View>
            </Card>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}
function createStyles(colors: Palette) {
  return StyleSheet.create({
  content: { padding: 16, paddingTop: 6, paddingBottom: LIST_BOTTOM_PADDING, gap: 14 },
  segment: { flexDirection: 'row', backgroundColor: colors.graySoft, borderRadius: 999, padding: 4 },
  segmentItem: { flex: 1, minHeight: MIN_TOUCH - 4, alignItems: 'center', justifyContent: 'center', borderRadius: 999 },
  segmentActive: { backgroundColor: colors.primary },
  segmentText: { fontWeight: '800', color: colors.muted },
  segmentTextActive: { color: colors.onPrimary },
  row: { flexDirection: 'row', gap: 12 },
  iconBox: { width: 52, height: 52, borderRadius: 16, backgroundColor: colors.greenSoft, alignItems: 'center', justifyContent: 'center' },
  iconCritico: { backgroundColor: colors.primarySoft },
  iconAtencao: { backgroundColor: colors.amberSoft },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' },
  title: { fontWeight: '900', color: colors.text, fontSize: 15.5, flexShrink: 1 },
  muted: { color: colors.muted, fontSize: 13.5, lineHeight: 19 },
  detail: { fontWeight: '700', color: colors.text, fontSize: 13.5 },
  });
}
