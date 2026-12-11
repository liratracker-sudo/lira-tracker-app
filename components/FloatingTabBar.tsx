import React, { useEffect, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Dimensions,
  Animated,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import * as Haptics from 'expo-haptics';
import { Car, KeyRound, Wrench, Receipt, Settings } from 'lucide-react-native';
import { COLORS, FONTS } from '../constants/theme';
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
  const screenWidth = Dimensions.get('window').width;
  const { hasActiveRentals } = useAuth();

  // Filtra rotas com href: null e esconde 'rentals' se hasActiveRentals for false
  const visibleRoutes = state.routes.filter((route) => {
    if (route.name === 'rentals' && !hasActiveRentals) {
      return false;
    }
    const options = descriptors[route.key]?.options as any;
    return options?.href !== null;
  });

  // Largura total da barra = tela - 32 (left 16 + right 16)
  const barWidth = screenWidth - 32;
  const tabWidth = barWidth / (visibleRoutes.length || 4);

  // Encontra o índice da rota focada entre as visíveis
  const focusedRoute = state.routes[state.index];
  const visibleIndex = visibleRoutes.findIndex((r) => r.key === focusedRoute?.key);
  const activeIndex = visibleIndex >= 0 ? visibleIndex : 0;

  // Animação da posição do pontinho 6px deslizante
  const dotTranslateX = useRef(
    new Animated.Value(activeIndex * tabWidth + tabWidth / 2 - 3)
  ).current;

  useEffect(() => {
    Animated.timing(dotTranslateX, {
      toValue: activeIndex * tabWidth + tabWidth / 2 - 3,
      duration: 250,
      useNativeDriver: true,
    }).start();
  }, [activeIndex, tabWidth, dotTranslateX]);

  return (
    <View
      style={[
        styles.container,
        {
          bottom: insets.bottom + 12,
        },
      ]}
      pointerEvents="box-none"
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
            <Icon size={25} color={COLORS.onPrimary} />
          </View>
        ) : (
          <View style={styles.inactiveIconBox}>
            <Icon size={23} color="#9CA3AF" />
          </View>
        )}

        <Text
          numberOfLines={1}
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
  container: {
    position: 'absolute',
    left: 16,
    right: 16,
    height: 76,
    zIndex: 9999,
  },
  blurWrapper: {
    flex: 1,
    height: 76,
    borderRadius: 28,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.45,
    shadowRadius: 20,
    elevation: 12,
  },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(14, 14, 17, 0.94)',
  },
  tabsRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingHorizontal: 4,
  },
  tabButton: {
    flex: 1,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabContent: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  activeIconBox: {
    width: 56,
    height: 56,
    borderRadius: 18,
    backgroundColor: COLORS.primary,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.45,
    shadowRadius: 8,
    elevation: 6,
    marginBottom: -4,
  },
  inactiveIconBox: {
    width: 56,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
  },
  tabLabel: {
    fontFamily: FONTS.medium,
    fontSize: 10.5,
    marginTop: 2,
    textAlign: 'center',
  },
  slidingDot: {
    position: 'absolute',
    bottom: 4,
    left: 0,
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: COLORS.primaryBright,
  },
});
