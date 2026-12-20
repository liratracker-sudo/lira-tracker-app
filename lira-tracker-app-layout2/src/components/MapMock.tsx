
import React, { useEffect, useRef } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useMemo } from 'react';
import { Palette } from '../theme/theme';
import { useTheme } from '../theme/ThemeContext';
import { Vehicle } from '../data/types';

/**
 * Mapa visual substituível (mock claro diurno), para compilar sem token.
 * Produção: trocar por Mapbox (padrão da plataforma), token via ambiente,
 * mantendo esta mesma interface de pins.
 *
 * TOQUE (iOS): toda a decoração (ruas, rota, brilhos) fica com
 * pointerEvents="none". Só os pins são Pressable, acima da decoração,
 * com hitSlop. Nada cobre a tela inteira interceptando toque.
 */
export function MapMock({ vehicles, height = 300, onSelect, route = false }: {
  vehicles: Vehicle[]; height?: number; onSelect?: (v: Vehicle) => void; route?: boolean;
}) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const pulse = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration: 1100, useNativeDriver: true }),
      Animated.timing(pulse, { toValue: 0, duration: 1100, useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [pulse]);
  const positions = [
    { left: '18%', top: '58%' }, { left: '46%', top: '34%' }, { left: '70%', top: '55%' },
    { left: '30%', top: '18%' }, { left: '80%', top: '22%' },
  ] as const;
  return (
    <View style={[styles.map, { height }]}>
      {/* Decoração: NUNCA intercepta toque */}
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <View key={`h${i}`} style={[styles.streetH, { top: `${12 + i * 16}%` }]} />
        ))}
        {[0, 1, 2, 3, 4].map((i) => (
          <View key={`v${i}`} style={[styles.streetV, { left: `${10 + i * 20}%` }]} />
        ))}
        <View style={styles.park} />
        {route ? <View style={styles.route} /> : null}
        <Text style={styles.mapLabel}>Mapa (demonstração) • Mapbox em produção</Text>
      </View>
      {vehicles.slice(0, 5).map((v, i) => (
        <Pressable key={v.id} accessibilityRole="button" accessibilityLabel={`${v.model} no mapa`}
          hitSlop={14} onPress={() => onSelect?.(v)}
          style={[styles.pinWrap, positions[i]]}>
          <Animated.View pointerEvents="none" style={[styles.pinPulse, {
            opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.45, 0] }),
            transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 2.1] }) }],
          }]} />
          <View style={[styles.pin, v.status !== 'andando' && styles.pinIdle]}>
            <Ionicons name="car" size={18} color="#fff" />
          </View>
          <Text style={styles.pinLabel}>{v.speedKmh} km/h</Text>
        </Pressable>
      ))}
    </View>
  );
}

function createStyles(colors: Palette) {
  return StyleSheet.create({
  map: { backgroundColor: colors.mapBg, borderRadius: 20, overflow: 'hidden', borderWidth: 1, borderColor: colors.border },
  streetH: { position: 'absolute', left: 0, right: 0, height: 10, backgroundColor: colors.mapStreet, opacity: 0.9, transform: [{ rotate: '-8deg' }] },
  streetV: { position: 'absolute', top: 0, bottom: 0, width: 10, backgroundColor: colors.mapStreet, opacity: 0.9, transform: [{ rotate: '10deg' }] },
  park: { position: 'absolute', left: '4%', top: '6%', width: '30%', height: '26%', borderRadius: 18, backgroundColor: colors.mapPark },
  route: { position: 'absolute', left: '14%', top: '62%', width: '62%', height: 5, borderRadius: 3, backgroundColor: colors.primary, transform: [{ rotate: '-24deg' }] },
  mapLabel: { position: 'absolute', left: 12, bottom: 10, fontSize: 11, color: colors.muted, backgroundColor: colors.mapLabelBg, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, overflow: 'hidden' },
  pinWrap: { position: 'absolute', alignItems: 'center', zIndex: 3, elevation: 3 },
  pinPulse: { position: 'absolute', top: 2, width: 36, height: 36, borderRadius: 18, backgroundColor: colors.primary },
  pin: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center',
    borderWidth: 2, borderColor: colors.menuRing, shadowColor: colors.shadow, shadowOpacity: 0.2, shadowRadius: 6, shadowOffset: { width: 0, height: 3 }, elevation: 4 },
  pinIdle: { backgroundColor: colors.pinIdle },
  pinLabel: { marginTop: 3, fontSize: 11, fontWeight: '700', color: colors.text, backgroundColor: colors.mapLabelBg, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 8, overflow: 'hidden' },
  });
}
