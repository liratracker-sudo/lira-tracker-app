import React, { useEffect, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  useWindowDimensions,
  Animated,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import * as Haptics from 'expo-haptics';
import { Car, KeyRound, Wrench, Receipt, Settings } from 'lucide-react-native';
import { COLORS, FONTS, FONT_SCALE } from '../constants/theme';
import { useAuth } from '../contexts/AuthContext';

const TAB_CONFIG: Record<
  string,
  { label: string; Icon: React.ComponentType<any> }
> = {
  vehicles: { label: 'Veículos', Icon: Car },
  rentals: { label: 'Locações', Icon: KeyRound },
  maintenance: { label: 'Manutenção', Icon: Wrench },
  invoices: { label: 'Faturas', Icon: Receipt },
  settings: { label: 'Ajustes', Icon: Settings },
};

export const FloatingTabBar: React.FC<BottomTabBarProps> = ({
  state,
  descriptors,
  navigation,
}) => {
  const insets = useSafeAreaInsets();
  const { width: screenWidth } = useWindowDimensions();
  const { hasActiveRentals } = useAuth();

  // Filtra rotas com href: null e esconde 'rentals' se hasActiveRentals for false
  const visibleRoutes = state.routes.filter((route) => {
    if (route.name === 'rentals' && !hasActiveRentals) {
      return false;
    }
    const options = descriptors[route.key]?.options as any;
    return options?.href !== null;
  });

  // Largura útil da barra = tela - 28 (paddingHorizontal 14 de cada lado) - 8 (paddingHorizontal 4 do tabsRow)
  const barInnerWidth = Math.max(240, screenWidth - 36);
  const tabWidth = barInnerWidth / (visibleRoutes.length || 4);

  // Encontra o índice da rota focada entre as visíveis
  const focusedRoute = state.routes[state.index];
  const visibleIndex = visibleRoutes.findIndex((r) => r.key === focusedRoute?.key);
  const activeIndex = visibleIndex >= 0 ? visibleIndex : 0;

  // Animação da posição do pontinho 6px deslizante (4 = paddingHorizontal do tabsRow)
  const targetDotX = 4 + activeIndex * tabWidth + tabWidth / 2 - 3;
  const dotTranslateX = useRef(new Animated.Value(targetDotX)).current;

  useEffect(() => {
    Animated.timing(dotTranslateX, {
      toValue: targetDotX,
      duration: 250,
      useNativeDriver: true,
    }).start();
  }, [targetDotX, dotTranslateX]);

  return (
    <View
      style={[
        styles.footerWrap,
        {
          paddingBottom: Math.max(insets.bottom, 10),
        },
      ]}
    >
      <View style={styles.blurWrapper}>
        <View style={styles.overlay} />

        <View style={styles.tabsRow}>
          {visibleRoutes.map((route, index) => {
            const isFocused = activeIndex === index;
            const config = TAB_CONFIG[route.name] || {
              label: route.name,
              Icon: Car,
            };
            const Icon = config.Icon;

            return (
              <TabItem
                key={route.key}
                isFocused={isFocused}
                label={config.label}
                Icon={Icon}
                onPress={() => {
                  try {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  } catch {
                    // haptics fallback
                  }

                  const event = navigation.emit({
                    type: 'tabPress',
                    target: route.key,
                    canPreventDefault: true,
                  });

                  if (!isFocused && !event.defaultPrevented) {
                    navigation.navigate(route.name);
                  }
                }}
              />
            );
          })}
        </View>

        {/* Pontinho indicador deslizante de 6px */}
        <Animated.View
          style={[
            styles.slidingDot,
            { transform: [{ translateX: dotTranslateX }] },
          ]}
        />
      </View>
    </View>
  );
};

interface TabItemProps {
  isFocused: boolean;
  label: string;
  Icon: React.ComponentType<any>;
  onPress: () => void;
}

const TabItem: React.FC<TabItemProps> = ({
  isFocused,
  label,
  Icon,
  onPress,
}) => {
  const scale = useRef(new Animated.Value(1)).current;

  const handlePressIn = () => {
    Animated.spring(scale, {
      toValue: 0.9,
      damping: 15,
      stiffness: 250,
      useNativeDriver: true,
    }).start();
  };

  const handlePressOut = () => {
    Animated.spring(scale, {
      toValue: 1,
      damping: 15,
      stiffness: 250,
      useNativeDriver: true,
    }).start();
  };

  return (
    <TouchableOpacity
      activeOpacity={0.9}
      onPress={onPress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      style={styles.tabButton}
    >
      <Animated.View style={[styles.tabContent, { transform: [{ scale }] }]}>
        {isFocused ? (
          <View style={styles.activeIconBox}>
            <Icon size={21} color={COLORS.onPrimary} />
          </View>
        ) : (
          <View style={styles.inactiveIconBox}>
            <Icon size={20} color="#9CA3AF" />
          </View>
        )}

        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.78}
          maxFontSizeMultiplier={FONT_SCALE.compact}
          style={[
            styles.tabLabel,
            { color: isFocused ? COLORS.primaryBright : '#9CA3AF' },
          ]}
        >
          {label}
        </Text>
      </Animated.View>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  footerWrap: {
    backgroundColor: COLORS.background,
    paddingHorizontal: 14,
    paddingTop: 6,
  },
  blurWrapper: {
    minHeight: 72,
    borderRadius: 26,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.28,
    shadowRadius: 14,
    elevation: 10,
  },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(14, 14, 17, 0.96)',
  },
  tabsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingHorizontal: 4,
    paddingTop: 7,
    paddingBottom: 9,
  },
  tabButton: {
    flex: 1,
    minWidth: 0,
    paddingHorizontal: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabContent: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  activeIconBox: {
    width: 44,
    height: 38,
    borderRadius: 14,
    backgroundColor: COLORS.primary,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.4,
    shadowRadius: 6,
    elevation: 5,
    marginBottom: 3,
  },
  inactiveIconBox: {
    width: 44,
    height: 38,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 3,
  },
  tabLabel: {
    fontFamily: FONTS.medium,
    fontSize: 10.5,
    lineHeight: 13,
    textAlign: 'center',
    width: '100%',
  },
  slidingDot: {
    position: 'absolute',
    bottom: 3,
    left: 0,
    width: 6,
    height: 4,
    borderRadius: 2,
    backgroundColor: COLORS.primaryBright,
  },
});
