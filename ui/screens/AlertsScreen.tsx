import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../contexts/AuthContext';
import { AppAlertItem, api } from '../../services/api';
import { Palette, LIST_BOTTOM_PADDING, MIN_TOUCH } from '../theme/theme';
import { useTheme } from '../theme/ThemeContext';
import { ScreenName } from '../types';
import { Card, ErrorBanner, ScreenHeader } from '../components/ui';

const ICONS: Record<string, string> = {
  velocidade: 'speedometer',
  cerca: 'scan',
  ignicao: 'key',
  bateria: 'battery-half',
  risco: 'warning',
  violacao: 'shield',
  manutencao: 'construct',
};

export function AlertsScreen({
  navigate,
  onUnreadChange,
}: {
  navigate: (s: ScreenName) => void;
  onUnreadChange?: (count: number) => void;
}) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { token } = useAuth();

  const [period, setPeriod] = useState<'today' | 'week'>('today');
  const [alerts, setAlerts] = useState<AppAlertItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    async (targetPeriod: 'today' | 'week', isRefresh = false) => {
      if (!token) return;
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        const res = await api.getAlerts(token, targetPeriod);
        setAlerts(res.alerts);
        onUnreadChange?.(res.unread_count);
      } catch (err: any) {
        setError(err?.message || 'Não foi possível carregar os alertas.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [token, onUnreadChange]
  );

  useEffect(() => {
    void load(period);
  }, [load, period]);

  return (
    <View style={{ flex: 1 }}>
      <ScreenHeader
        title="Alertas"
        subtitle="Histórico de eventos"
        onBack={() => navigate('inicio')}
      />
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => load(period, true)}
            tintColor={colors.primary}
            colors={[colors.primary]}
          />
        }
      >
        <View style={styles.segment}>
          {(
            [
              ['today', 'Hoje'],
              ['week', 'Semana'],
            ] as const
          ).map(([key, label]) => (
            <Pressable
              key={key}
              accessibilityRole="button"
              accessibilityLabel={label}
              accessibilityState={{ selected: period === key }}
              hitSlop={6}
              onPress={() => setPeriod(key)}
              style={[styles.segmentItem, period === key && styles.segmentActive]}
            >
              <Text style={[styles.segmentText, period === key && styles.segmentTextActive]}>
                {label}
              </Text>
            </Pressable>
          ))}
        </View>

        {error ? <ErrorBanner message={error} onRetry={() => load(period)} /> : null}

        {loading && alerts.length === 0 ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" color={colors.primary} />
            <Text style={styles.muted}>Carregando alertas...</Text>
          </View>
        ) : alerts.length === 0 && !error ? (
          <Card style={styles.emptyCard}>
            <Ionicons name="notifications-off-outline" size={34} color={colors.muted} />
            <Text style={styles.title}>Nenhum alerta neste período</Text>
            <Text style={[styles.muted, { textAlign: 'center' }]}>
              {period === 'today'
                ? 'Sem eventos registrados hoje até o momento.'
                : 'Sem eventos registrados nos últimos 7 dias.'}
            </Text>
          </Card>
        ) : (
          <View style={{ gap: 12 }}>
            {alerts.map((a) => (
              <Card key={a.id} style={styles.row}>
                <View
                  style={[
                    styles.iconBox,
                    a.level === 'critico' && styles.iconCritico,
                    a.level === 'atencao' && styles.iconAtencao,
                  ]}
                >
                  <Ionicons
                    name={(ICONS[a.kind] ?? 'notifications') as never}
                    size={24}
                    color={
                      a.level === 'ok'
                        ? colors.green
                        : a.level === 'atencao'
                          ? colors.amber
                          : colors.primary
                    }
                  />
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.title}>{a.title}</Text>
                    <Text style={styles.muted}>{a.time}</Text>
                  </View>
                  <Text style={styles.muted}>{a.vehicle}</Text>
                  {a.address ? <Text style={styles.muted}>{a.address}</Text> : null}
                  {a.detail ? (
                    <Text style={[styles.detail, a.level === 'critico' && { color: colors.primary }]}>
                      {a.detail}
                    </Text>
                  ) : null}
                </View>
              </Card>
            ))}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

function createStyles(colors: Palette) {
  return StyleSheet.create({
    content: { padding: 16, paddingTop: 6, paddingBottom: LIST_BOTTOM_PADDING, gap: 14 },
    center: { paddingVertical: 30, alignItems: 'center', gap: 10 },
    emptyCard: { alignItems: 'center', gap: 8, paddingVertical: 28 },
    segment: { flexDirection: 'row', backgroundColor: colors.graySoft, borderRadius: 999, padding: 4 },
    segmentItem: {
      flex: 1,
      minHeight: MIN_TOUCH - 4,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: 999,
    },
    segmentActive: { backgroundColor: colors.primary },
    segmentText: { fontWeight: '800', color: colors.muted },
    segmentTextActive: { color: colors.onPrimary },
    row: { flexDirection: 'row', gap: 12 },
    iconBox: {
      width: 52,
      height: 52,
      borderRadius: 16,
      backgroundColor: colors.greenSoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    iconCritico: { backgroundColor: colors.primarySoft },
    iconAtencao: { backgroundColor: colors.amberSoft },
    rowBetween: { flexDirection: 'row', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' },
    title: { fontWeight: '900', color: colors.text, fontSize: 15.5, flexShrink: 1 },
    muted: { color: colors.muted, fontSize: 13.5, lineHeight: 19 },
    detail: { fontWeight: '700', color: colors.text, fontSize: 13.5 },
  });
}
