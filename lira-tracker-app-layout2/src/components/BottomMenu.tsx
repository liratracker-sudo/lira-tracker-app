import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useMemo } from 'react';
import { Palette } from '../theme/theme';
import { useTheme } from '../theme/ThemeContext';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MIN_TOUCH } from '../theme/theme';
import { ScreenName } from '../data/types';

type Item = { key: ScreenName; label: string; icon: string; family: 'ion' | 'mci' };

/**
 * Menu inferior — Opção 3 aprovada: botão central circular vermelho elevado
 * (Mapa/pino) e Início, Veículos, Fatura e Perfil ao redor, em barra curva
 * arredondada, com ícones modernos personalizados.
 *
 * iOS / toque bloqueado — como este menu é seguro:
 * - O menu continua NO FLUXO da tela (não é position:absolute sobre o
 *   conteúdo). O espaço que o botão central "sobe" é reservado dentro do
 *   próprio menu (paddingTop do wrapper), então ele nunca cobre o último
 *   item de nenhuma lista nem rouba toque do conteúdo acima.
 * - Toda decoração (anel, brilho, curva, ponto do selecionado) usa
 *   pointerEvents="none"; só os 5 Pressable recebem toque.
 * - Áreas de toque >= 48pt (centro: 64pt) com hitSlop.
 * - Inset inferior da barra de gestos respeitado; nomes sem altura fixa e
 *   sem allowFontScaling desligado, para fonte ampliada não cortar.
 */
const LEFT: Item[] = [
  { key: 'inicio', label: 'Início', icon: 'home-variant', family: 'mci' },
  { key: 'veiculos', label: 'Veículos', icon: 'car-side', family: 'mci' },
];
const RIGHT: Item[] = [
  { key: 'fatura', label: 'Fatura', icon: 'receipt', family: 'mci' },
  { key: 'perfil', label: 'Perfil', icon: 'account-circle-outline', family: 'mci' },
];

function MenuItem({ item, active, onPress }: { item: Item; active: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const color = active ? colors.primary : colors.muted;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={item.label}
      accessibilityState={{ selected: active }}
      hitSlop={6}
      onPress={onPress}
      style={({ pressed }) => [styles.item, pressed && styles.pressed]}
    >
      <MaterialCommunityIcons name={item.icon as never} size={26} color={color} />
      <Text style={[styles.label, active && styles.labelActive]} numberOfLines={1}>
        {item.label}
      </Text>
      <View pointerEvents="none" style={[styles.dot, active && styles.dotActive]} />
    </Pressable>
  );
}

export function BottomMenu({ current, onNavigate }: { current: ScreenName; onNavigate: (s: ScreenName) => void }) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const insets = useSafeAreaInsets();
  const activeKey: ScreenName = ['detalhe', 'manutencao', 'locacoes'].includes(current) ? 'veiculos'
    : ['alertas', 'ajustes'].includes(current) ? 'perfil' : current;
  const mapActive = activeKey === 'mapa';

  return (
    <View style={styles.wrapper}>
      {/* Brilho avermelhado atrás do botão central: decoração, sem toque. */}
      <View pointerEvents="none" style={styles.glow} />
      <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 8) }]}>
        {LEFT.map((item) => (
          <MenuItem key={item.key} item={item} active={activeKey === item.key} onPress={() => onNavigate(item.key)} />
        ))}

        {/* Botão central elevado (Mapa). A elevação é marginTop negativo
            DENTRO do espaço reservado do wrapper — não sobrepõe o conteúdo. */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Mapa"
          accessibilityState={{ selected: mapActive }}
          hitSlop={8}
          onPress={() => onNavigate('mapa')}
          style={({ pressed }) => [styles.centerSlot, pressed && styles.pressed]}
        >
          <View pointerEvents="none" style={[styles.centerButton, mapActive && styles.centerButtonActive]}>
            <View style={styles.centerIcons}>
              <Ionicons name="location" size={30} color="#fff" />
              <MaterialCommunityIcons name="map-outline" size={15} color="#fff" style={styles.centerMapIcon} />
            </View>
          </View>
          <Text style={[styles.label, styles.centerLabel, mapActive && styles.labelActive]} numberOfLines={1}>
            Mapa
          </Text>
          <View pointerEvents="none" style={[styles.dot, mapActive && styles.dotActive]} />
        </Pressable>

        {RIGHT.map((item) => (
          <MenuItem key={item.key} item={item} active={activeKey === item.key} onPress={() => onNavigate(item.key)} />
        ))}
      </View>
    </View>
  );
}

const CENTER_SIZE = 64;

function createStyles(colors: Palette) {
  return StyleSheet.create({
  // paddingTop reserva, dentro do fluxo, o espaço do botão elevado.
  wrapper: { paddingTop: 30, backgroundColor: 'transparent' },
  glow: {
    position: 'absolute', top: 6, alignSelf: 'center', width: 104, height: 104, borderRadius: 52,
    backgroundColor: colors.primarySoft, opacity: 0.85,
  },
  bar: {
    flexDirection: 'row', alignItems: 'flex-end', backgroundColor: colors.menuBg,
    borderTopLeftRadius: 34, borderTopRightRadius: 34,
    borderTopWidth: 1, borderTopColor: colors.border,
    paddingTop: 8, paddingHorizontal: 6,
    shadowColor: colors.shadow, shadowOpacity: 0.12, shadowRadius: 14, shadowOffset: { width: 0, height: -4 },
    elevation: 10,
  },
  item: {
    flex: 1, minHeight: MIN_TOUCH + 10, minWidth: MIN_TOUCH,
    alignItems: 'center', justifyContent: 'flex-end', gap: 2, paddingVertical: 4,
  },
  centerSlot: { flex: 1, alignItems: 'center', justifyContent: 'flex-end' },
  centerButton: {
    width: CENTER_SIZE, height: CENTER_SIZE, borderRadius: CENTER_SIZE / 2,
    marginTop: -42, // sobe para dentro do espaço reservado do wrapper
    backgroundColor: colors.primary, borderWidth: 5, borderColor: colors.menuRing,
    alignItems: 'center', justifyContent: 'center',
    shadowColor: colors.primaryDark, shadowOpacity: 0.4, shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 }, elevation: 12, zIndex: 2,
  },
  centerButtonActive: { backgroundColor: colors.primaryDark },
  centerIcons: { alignItems: 'center', justifyContent: 'center' },
  centerMapIcon: { marginTop: -9, marginLeft: 16 },
  label: { fontSize: 12, color: colors.muted, fontWeight: '600', textAlign: 'center' },
  centerLabel: { marginTop: 3 },
  labelActive: { color: colors.primary, fontWeight: '800' },
  dot: { width: 5, height: 5, borderRadius: 3, backgroundColor: 'transparent', marginTop: 2 },
  dotActive: { backgroundColor: colors.primary },
  pressed: { opacity: 0.75 },
  });
}
