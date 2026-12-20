import React, { useEffect, useMemo, useRef } from 'react';
import { AccessibilityInfo, Animated, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Palette } from '../theme/theme';
import { useTheme } from '../theme/ThemeContext';

/**
 * Decoração animada do topo da tela de login.
 * Sem dados fictícios (nenhum veículo, placa ou velocidade falsa).
 * Todos os elementos usam pointerEvents="none" para nunca bloquear toque no iOS.
 */
export function DecorativeHeroMap({ height = 220 }: { height?: number }) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const pulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    let loop: Animated.CompositeAnimation | null = null;
    let cancelled = false;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((reduce) => {
        if (cancelled || reduce) return;
        loop = Animated.loop(
          Animated.sequence([
            Animated.timing(pulse, { toValue: 1, duration: 1250, useNativeDriver: true }),
            Animated.timing(pulse, { toValue: 0, duration: 1250, useNativeDriver: true }),
          ])
        );
        loop.start();
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      loop?.stop();
    };
  }, [pulse]);

  return (
    <View pointerEvents="none" style={[styles.map, { height }]}>
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <View key={`h${i}`} style={[styles.streetH, { top: `${12 + i * 16}%` }]} />
      ))}
      {[0, 1, 2, 3, 4].map((i) => (
        <View key={`v${i}`} style={[styles.streetV, { left: `${10 + i * 20}%` }]} />
      ))}
      <View style={styles.park} />
      <View style={styles.route} />
      <View style={styles.pinWrap}>
        <Animated.View
          style={[
            styles.pinPulse,
            {
              opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.42, 0] }),
              transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 2.2] }) }],
            },
          ]}
        />
        <View style={styles.pin}>
          <Ionicons name="location" size={20} color="#fff" />
        </View>
      </View>
    </View>
  );
}

function createStyles(colors: Palette) {
  return StyleSheet.create({
    map: {
      backgroundColor: colors.mapBg,
      borderRadius: 20,
      overflow: 'hidden',
      borderWidth: 1,
      borderColor: colors.border,
    },
    streetH: {
      position: 'absolute',
      left: 0,
      right: 0,
      height: 10,
      backgroundColor: colors.mapStreet,
      opacity: 0.9,
      transform: [{ rotate: '-8deg' }],
    },
    streetV: {
      position: 'absolute',
      top: 0,
      bottom: 0,
      width: 10,
      backgroundColor: colors.mapStreet,
      opacity: 0.9,
      transform: [{ rotate: '10deg' }],
    },
    park: {
      position: 'absolute',
      left: '4%',
      top: '6%',
      width: '30%',
      height: '26%',
      borderRadius: 18,
      backgroundColor: colors.mapPark,
    },
    route: {
      position: 'absolute',
      left: '16%',
      top: '56%',
      width: '56%',
      height: 5,
      borderRadius: 3,
      backgroundColor: colors.primary,
      transform: [{ rotate: '-20deg' }],
    },
    pinWrap: {
      position: 'absolute',
      left: '64%',
      top: '28%',
      alignItems: 'center',
      justifyContent: 'center',
    },
    pinPulse: {
      position: 'absolute',
      width: 44,
      height: 44,
      borderRadius: 22,
      backgroundColor: colors.primary,
    },
    pin: {
      width: 44,
      height: 44,
      borderRadius: 22,
      backgroundColor: colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 3,
      borderColor: colors.menuRing,
      shadowColor: colors.shadow,
      shadowOpacity: 0.28,
      shadowRadius: 8,
      shadowOffset: { width: 0, height: 4 },
      elevation: 5,
    },
  });
}
