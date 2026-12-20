import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { useAuth, KEYS } from '../../contexts/AuthContext';
import { NotificationPrefs, api } from '../../services/api';
import { Palette, LIST_BOTTOM_PADDING, MIN_TOUCH } from '../theme/theme';
import { useTheme } from '../theme/ThemeContext';
import { ScreenName } from '../types';
import { Card, ErrorBanner, ScreenHeader } from '../components/ui';

type ToggleKey = Exclude<keyof NotificationPrefs, 'speed_limit_kmh'>;

interface NotifItem {
  key: ToggleKey;
  icon: string;
  title: string;
  desc: string;
}

const ITEMS: NotifItem[] = [
  { key: 'ignition_on', icon: 'key', title: 'Ignição ligada', desc: 'Avisar quando o veículo for ligado' },
  { key: 'ignition_off', icon: 'power', title: 'Ignição desligada', desc: 'Avisar quando o veículo for desligado' },
  { key: 'speed', icon: 'speedometer', title: 'Excesso de velocidade', desc: 'Alertar se ultrapassar o limite definido' },
  { key: 'risk', icon: 'warning', title: 'Área de risco', desc: 'Notificar ao entrar em zona de risco' },
  { key: 'power', icon: 'shield', title: 'Violação do rastreador', desc: 'Alertar em caso de interferência ou remoção' },
  { key: 'geofence', icon: 'scan', title: 'Cerca eletrônica', desc: 'Avisar ao sair ou entrar da área permitida' },
  { key: 'low_battery', icon: 'battery-half', title: 'Bateria baixa', desc: 'Avisar quando a bateria do veículo estiver fraca' },
  { key: 'maintenance', icon: 'construct', title: 'Manutenção se aproximando', desc: 'Avisar quando uma manutenção estiver perto' },
];

const DEFAULT_PREFS: NotificationPrefs = {
  ignition_on: true,
  ignition_off: true,
  speed: true,
  risk: true,
  power: true,
  geofence: true,
  low_battery: true,
  maintenance: true,
  anchor: true,
  speed_limit_kmh: 80,
};

export function SettingsScreen({ navigate }: { navigate: (s: ScreenName) => void }) {
  const { colors, themeName, setThemeName } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const {
    token,
    mapProvider,
    biometricsAvailable,
    biometricsEnabled,
    enableBiometrics,
    disableBiometrics,
  } = useAuth();

  const [prefs, setPrefs] = useState<NotificationPrefs>(DEFAULT_PREFS);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const serverPrefs = await api.getNotificationPrefs(token);
      setPrefs(serverPrefs);
      await AsyncStorage.setItem(KEYS.NOTIF_PREFS, JSON.stringify(serverPrefs)).catch(() => {});
    } catch (err: any) {
      setError(err?.message || 'Não foi possível carregar suas preferências.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  const persist = async (patch: Partial<NotificationPrefs>) => {
    if (!token) return;
    const prev = prefs;
    const optimistic = { ...prefs, ...patch };
    setPrefs(optimistic);
    setSaving(true);
    try {
      const saved = await api.updateNotificationPrefs(token, patch);
      setPrefs(saved);
      await AsyncStorage.setItem(KEYS.NOTIF_PREFS, JSON.stringify(saved)).catch(() => {});
    } catch (err: any) {
      setPrefs(prev);
      Alert.alert(
        'Não foi possível salvar',
        err?.message || 'Verifique sua conexão e tente novamente.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleToggleBiometrics = async (next: boolean) => {
    if (next) {
      const res = await enableBiometrics();
      if (res.needsPassword) {
        Alert.alert(
          'Ativar biometria',
          'Saia e entre novamente com e-mail e senha para cadastrar sua biometria com segurança.'
        );
      }
    } else {
      await disableBiometrics();
    }
  };

  return (
    <View style={{ flex: 1 }}>
      <ScreenHeader
        title="Ajustes"
        subtitle={saving ? 'Salvando...' : 'Notificações e preferências'}
        onBack={() => navigate('perfil')}
      />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {error ? <ErrorBanner message={error} onRetry={load} /> : null}

        <Text style={styles.sectionTitle}>Notificações</Text>
        <Card style={{ paddingVertical: 6 }}>
          {loading ? (
            <View style={styles.center}>
              <ActivityIndicator size="small" color={colors.primary} />
            </View>
          ) : (
            ITEMS.map((item, index) => (
              <View key={item.key}>
                {index > 0 ? <View pointerEvents="none" style={styles.divider} /> : null}
                <View style={styles.row}>
                  <View style={styles.iconBox}>
                    <Ionicons name={item.icon as never} size={22} color={colors.primary} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.itemTitle}>{item.title}</Text>
                    <Text style={styles.muted}>{item.desc}</Text>
                    {item.key === 'speed' && prefs.speed ? (
                      <View style={styles.stepper}>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel="Diminuir limite de velocidade"
                          hitSlop={8}
                          onPress={() =>
                            persist({
                              speed_limit_kmh: Math.max(30, prefs.speed_limit_kmh - 10),
                            })
                          }
                          style={styles.stepBtn}
                        >
                          <Ionicons name="remove" size={20} color={colors.primary} />
                        </Pressable>
                        <Text style={styles.stepValue}>{prefs.speed_limit_kmh} km/h</Text>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel="Aumentar limite de velocidade"
                          hitSlop={8}
                          onPress={() =>
                            persist({
                              speed_limit_kmh: Math.min(220, prefs.speed_limit_kmh + 10),
                            })
                          }
                          style={styles.stepBtn}
                        >
                          <Ionicons name="add" size={20} color={colors.primary} />
                        </Pressable>
                      </View>
                    ) : null}
                  </View>
                  <Switch
                    accessibilityLabel={item.title}
                    value={Boolean(prefs[item.key])}
                    onValueChange={(val) => persist({ [item.key]: val })}
                    trackColor={{ false: colors.switchTrackOff, true: colors.primary }}
                    thumbColor="#fff"
                  />
                </View>
              </View>
            ))
          )}
        </Card>

        <Text style={styles.sectionTitle}>Preferências</Text>
        <Card>
          <View style={styles.row}>
            <View style={styles.iconBox}>
              <Ionicons name="color-palette" size={22} color={colors.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.itemTitle}>Tema</Text>
              <Text style={styles.muted}>Padrão claro; escolha o black se preferir</Text>
            </View>
          </View>
          <View style={styles.themeRow}>
            {(
              [
                { key: 'light', label: 'Claro', icon: 'sunny' },
                { key: 'dark', label: 'Black', icon: 'moon' },
              ] as const
            ).map((option) => {
              const selected = themeName === option.key;
              return (
                <Pressable
                  key={option.key}
                  accessibilityRole="button"
                  accessibilityLabel={`Tema ${option.label}`}
                  accessibilityState={{ selected }}
                  hitSlop={6}
                  onPress={() => setThemeName(option.key)}
                  style={({ pressed }) => [
                    styles.themeOption,
                    selected && styles.themeOptionSelected,
                    pressed && styles.pressed,
                  ]}
                >
                  <Ionicons
                    name={option.icon}
                    size={22}
                    color={selected ? colors.onPrimary : colors.primary}
                  />
                  <Text
                    style={[
                      styles.themeOptionText,
                      selected && styles.themeOptionTextSelected,
                    ]}
                  >
                    {option.label}
                  </Text>
                  {selected ? (
                    <Ionicons name="checkmark-circle" size={20} color={colors.onPrimary} />
                  ) : null}
                </Pressable>
              );
            })}
          </View>
        </Card>

        <Card style={{ paddingVertical: 6 }}>
          {biometricsAvailable ? (
            <>
              <View style={styles.row}>
                <View style={styles.iconBox}>
                  <Ionicons name="finger-print" size={22} color={colors.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.itemTitle}>Biometria / Face ID</Text>
                  <Text style={styles.muted}>Entrar mais rápido com segurança</Text>
                </View>
                <Switch
                  accessibilityLabel="Biometria"
                  value={biometricsEnabled}
                  onValueChange={handleToggleBiometrics}
                  trackColor={{ false: colors.switchTrackOff, true: colors.primary }}
                  thumbColor="#fff"
                />
              </View>
              <View pointerEvents="none" style={styles.divider} />
            </>
          ) : null}
          <View style={styles.row}>
            <View style={styles.iconBox}>
              <Ionicons name="map" size={22} color={colors.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.itemTitle}>Mapa</Text>
              <Text style={styles.muted}>
                {mapProvider === 'google' ? 'Google Maps (empresa)' : 'Padrão (Mapbox)'}
              </Text>
            </View>
          </View>
          <View pointerEvents="none" style={styles.divider} />
          <View style={styles.row}>
            <View style={styles.iconBox}>
              <Ionicons name="globe" size={22} color={colors.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.itemTitle}>Idioma</Text>
              <Text style={styles.muted}>Português (Brasil)</Text>
            </View>
          </View>
        </Card>
      </ScrollView>
    </View>
  );
}

function createStyles(colors: Palette) {
  return StyleSheet.create({
    content: { padding: 16, paddingTop: 6, paddingBottom: LIST_BOTTOM_PADDING, gap: 14 },
    center: { paddingVertical: 20, alignItems: 'center' },
    sectionTitle: { fontSize: 18, fontWeight: '900', color: colors.text },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      minHeight: MIN_TOUCH + 18,
      paddingVertical: 8,
    },
    divider: { height: 1, backgroundColor: colors.border, marginLeft: 64 },
    iconBox: {
      width: 48,
      height: 48,
      borderRadius: 15,
      backgroundColor: colors.primarySoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    itemTitle: { fontWeight: '800', color: colors.text, fontSize: 15.5 },
    muted: { color: colors.muted, fontSize: 13.5, lineHeight: 19 },
    stepper: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 8 },
    stepBtn: {
      width: MIN_TOUCH,
      height: MIN_TOUCH,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.card,
    },
    stepValue: { fontWeight: '900', fontSize: 16, color: colors.text, minWidth: 76, textAlign: 'center' },
    themeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 6 },
    themeOption: {
      flexGrow: 1,
      flexBasis: '44%',
      minHeight: MIN_TOUCH + 10,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.input,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      paddingHorizontal: 14,
      paddingVertical: 12,
    },
    themeOptionSelected: { backgroundColor: colors.primary, borderColor: colors.primary },
    themeOptionText: { fontWeight: '800', fontSize: 16, color: colors.text },
    themeOptionTextSelected: { color: colors.onPrimary },
    pressed: { opacity: 0.75 },
  });
}
