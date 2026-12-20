
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useMemo } from 'react';
import { Palette } from '../theme/theme';
import { useTheme } from '../theme/ThemeContext';
import { LIST_BOTTOM_PADDING, MIN_TOUCH } from '../theme/theme';
import { ScreenName } from '../data/types';
import { Card, ScreenHeader } from '../components/ui';

interface NotifItem { key: string; icon: string; title: string; desc: string; }
const ITEMS: NotifItem[] = [
  { key: 'ignicaoLigada', icon: 'key', title: 'Ignição ligada', desc: 'Avisar quando o veículo for ligado' },
  { key: 'ignicaoDesligada', icon: 'power', title: 'Ignição desligada', desc: 'Avisar quando o veículo for desligado' },
  { key: 'velocidade', icon: 'speedometer', title: 'Excesso de velocidade', desc: 'Alertar se ultrapassar o limite definido' },
  { key: 'risco', icon: 'warning', title: 'Área de risco', desc: 'Notificar ao entrar em zona de risco' },
  { key: 'violacao', icon: 'shield', title: 'Violação do rastreador', desc: 'Alertar em caso de interferência ou remoção' },
  { key: 'cerca', icon: 'scan', title: 'Cerca eletrônica', desc: 'Avisar ao sair ou entrar da área permitida' },
  { key: 'bateria', icon: 'battery-half', title: 'Bateria baixa', desc: 'Avisar quando a bateria do veículo estiver fraca' },
  { key: 'manutencao', icon: 'construct', title: 'Manutenção se aproximando', desc: 'Avisar quando uma manutenção estiver perto' },
];

/** Ajustes de notificações.
 *  Violação do rastreador e bateria baixa LIGADAS por padrão (segurança).
 *  Em produção, persistir por usuário (AsyncStorage/API) sem resetar
 *  a preferência de quem já configurou. */
export function SettingsScreen({ navigate }: { navigate: (s: ScreenName) => void }) {
  const { colors, themeName, setThemeName } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [enabled, setEnabled] = useState<Record<string, boolean>>({
    ignicaoLigada: true, ignicaoDesligada: true, velocidade: true, risco: true,
    violacao: true, cerca: true, bateria: true, manutencao: true,
  });
  const [speedLimit, setSpeedLimit] = useState(80);
  const toggle = (key: string) => setEnabled((s) => ({ ...s, [key]: !s[key] }));

  return (
    <View style={{ flex: 1 }}>
      <ScreenHeader title="Ajustes" subtitle="Notificações e preferências" onBack={() => navigate('perfil')} />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Text style={styles.sectionTitle}>Notificações</Text>
        <Card style={{ paddingVertical: 6 }}>
          {ITEMS.map((item, index) => (
            <View key={item.key}>
              {index > 0 ? <View pointerEvents="none" style={styles.divider} /> : null}
              <View style={styles.row}>
                <View style={styles.iconBox}><Ionicons name={item.icon as never} size={22} color={colors.primary} /></View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.itemTitle}>{item.title}</Text>
                  <Text style={styles.muted}>{item.desc}</Text>
                  {item.key === 'velocidade' && enabled.velocidade ? (
                    <View style={styles.stepper}>
                      <Pressable accessibilityRole="button" accessibilityLabel="Diminuir limite de velocidade" hitSlop={8}
                        onPress={() => setSpeedLimit((v) => Math.max(30, v - 10))} style={styles.stepBtn}>
                        <Ionicons name="remove" size={20} color={colors.primary} />
                      </Pressable>
                      <Text style={styles.stepValue}>{speedLimit} km/h</Text>
                      <Pressable accessibilityRole="button" accessibilityLabel="Aumentar limite de velocidade" hitSlop={8}
                        onPress={() => setSpeedLimit((v) => Math.min(160, v + 10))} style={styles.stepBtn}>
                        <Ionicons name="add" size={20} color={colors.primary} />
                      </Pressable>
                    </View>
                  ) : null}
                </View>
                <Switch accessibilityLabel={item.title} value={!!enabled[item.key]}
                  onValueChange={() => toggle(item.key)}
                  trackColor={{ false: colors.switchTrackOff, true: colors.primary }} thumbColor="#fff" />
              </View>
            </View>
          ))}
        </Card>

        <Text style={styles.sectionTitle}>Preferências</Text>
        <Card>
          <View style={styles.row}>
            <View style={styles.iconBox}><Ionicons name="color-palette" size={22} color={colors.primary} /></View>
            <View style={{ flex: 1 }}>
              <Text style={styles.itemTitle}>Tema</Text>
              <Text style={styles.muted}>Padrão claro; escolha o black se preferir</Text>
            </View>
          </View>
          <View style={styles.themeRow}>
            {([
              { key: 'light', label: 'Claro', icon: 'sunny' },
              { key: 'dark', label: 'Black', icon: 'moon' },
            ] as const).map((option) => {
              const selected = themeName === option.key;
              return (
                <Pressable key={option.key} accessibilityRole="button"
                  accessibilityLabel={`Tema ${option.label}`}
                  accessibilityState={{ selected }} hitSlop={6}
                  onPress={() => setThemeName(option.key)}
                  style={({ pressed }) => [styles.themeOption, selected && styles.themeOptionSelected, pressed && styles.pressed]}>
                  <Ionicons name={option.icon} size={22} color={selected ? colors.onPrimary : colors.primary} />
                  <Text style={[styles.themeOptionText, selected && styles.themeOptionTextSelected]}>{option.label}</Text>
                  {selected ? <Ionicons name="checkmark-circle" size={20} color={colors.onPrimary} /> : null}
                </Pressable>
              );
            })}
          </View>
        </Card>
        <Card style={{ paddingVertical: 6 }}>
          {[
            { icon: 'map', title: 'Mapa', desc: 'Padrão (Mapbox)' },
            { icon: 'globe', title: 'Idioma', desc: 'Português (Brasil)' },
          ].map((p, index) => (
            <View key={p.title}>
              {index > 0 ? <View pointerEvents="none" style={styles.divider} /> : null}
              <Pressable accessibilityRole="button" accessibilityLabel={p.title} hitSlop={4} onPress={() => {}}
                style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
                <View style={styles.iconBox}><Ionicons name={p.icon as never} size={22} color={colors.primary} /></View>
                <View style={{ flex: 1 }}><Text style={styles.itemTitle}>{p.title}</Text><Text style={styles.muted}>{p.desc}</Text></View>
                <Ionicons name="chevron-forward" size={20} color={colors.muted} />
              </Pressable>
            </View>
          ))}
        </Card>
      </ScrollView>
    </View>
  );
}
function createStyles(colors: Palette) {
  return StyleSheet.create({
  content: { padding: 16, paddingTop: 6, paddingBottom: LIST_BOTTOM_PADDING, gap: 14 },
  sectionTitle: { fontSize: 18, fontWeight: '900', color: colors.text },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: MIN_TOUCH + 18, paddingVertical: 8 },
  divider: { height: 1, backgroundColor: colors.border, marginLeft: 64 },
  iconBox: { width: 48, height: 48, borderRadius: 15, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  itemTitle: { fontWeight: '800', color: colors.text, fontSize: 15.5 },
  muted: { color: colors.muted, fontSize: 13.5, lineHeight: 19 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 8 },
  stepBtn: { width: MIN_TOUCH, height: MIN_TOUCH, borderRadius: 14, borderWidth: 1, borderColor: colors.border,
    alignItems: 'center', justifyContent: 'center', backgroundColor: colors.card },
  stepValue: { fontWeight: '900', fontSize: 16, color: colors.text, minWidth: 76, textAlign: 'center' },
  themeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 6 },
  themeOption: { flexGrow: 1, flexBasis: '44%', minHeight: MIN_TOUCH + 10, borderRadius: 16,
    borderWidth: 1, borderColor: colors.border, backgroundColor: colors.input,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    paddingHorizontal: 14, paddingVertical: 12 },
  themeOptionSelected: { backgroundColor: colors.primary, borderColor: colors.primary },
  themeOptionText: { fontWeight: '800', fontSize: 16, color: colors.text },
  themeOptionTextSelected: { color: colors.onPrimary },
  pressed: { opacity: 0.75 },
  });
}
