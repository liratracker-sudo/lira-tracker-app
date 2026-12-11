import React, { useEffect, useRef } from 'react';
import { AppState, AppStateStatus } from 'react-native';
import { Tabs, useRouter, usePathname } from 'expo-router';
import { FloatingTabBar } from '../../components/FloatingTabBar';
import { COLORS } from '../../constants/theme';
import { useAuth } from '../../contexts/AuthContext';
import { api } from '../../services/api';

export default function TabsLayout() {
  const { token, hasActiveRentals, setHasActiveRentals } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const pathnameRef = useRef(pathname);
  pathnameRef.current = pathname;

  const fetchProfileStatus = async (authToken?: string) => {
    const t = authToken || token;
    if (!t) return;
    try {
      const profile = await api.getProfile(t);
      const active = Boolean(profile?.has_active_rentals === true);
      setHasActiveRentals(active);
      if (!active && pathnameRef.current?.includes('rentals')) {
        router.replace('/(tabs)/vehicles');
      }
    } catch (err) {
      console.warn('[TabsLayout] getProfile error:', err);
      // Se "has_active_rentals" for false (ou não vier), não renderiza
      setHasActiveRentals(false);
      if (pathnameRef.current?.includes('rentals')) {
        router.replace('/(tabs)/vehicles');
      }
    }
  };

  useEffect(() => {
    if (!token) return;

    // 1. Ao abrir o app
    fetchProfileStatus(token);

    // 2. Ao voltar para ele (background -> active)
    const subscription = AppState.addEventListener('change', (nextAppState: AppStateStatus) => {
      if (nextAppState === 'active') {
        fetchProfileStatus(token);
      }
    });

    return () => {
      subscription.remove();
    };
  }, [token]);

  // Se o estado hasActiveRentals virar false e o usuário estiver na aba Locações, redireciona para Veículos
  useEffect(() => {
    if (hasActiveRentals === false && pathname?.includes('rentals')) {
      router.replace('/(tabs)/vehicles');
    }
  }, [hasActiveRentals, pathname, router]);

  return (
    <Tabs
      detachInactiveScreens={false}
      tabBar={(props) => <FloatingTabBar {...props} />}
      screenOptions={{
        headerShown: false,
        tabBarShowLabel: false,
        freezeOnBlur: false,
        sceneStyle: { backgroundColor: COLORS.background },
      }}
    >
      <Tabs.Screen
        name="vehicles"
        options={{
          title: 'Veículos',
        }}
      />
      <Tabs.Screen
        name="rentals"
        options={{
          title: 'Locações',
          href: hasActiveRentals ? '/rentals' : null,
        }}
      />
      <Tabs.Screen
        name="maintenance"
        options={{
          title: 'Manutenção',
        }}
      />
      <Tabs.Screen
        name="invoices"
        options={{
          title: 'Faturas',
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: 'Ajustes',
        }}
      />
    </Tabs>
  );
}
