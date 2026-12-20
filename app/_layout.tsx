import 'react-native-gesture-handler';
import React, { useEffect, useRef, useState } from 'react';
import { View, ActivityIndicator, StyleSheet, Platform, AppState } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { enableFreeze, enableScreens } from 'react-native-screens';
import { Slot, Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import * as Notifications from 'expo-notifications';
import {
  useFonts,
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  PlusJakartaSans_800ExtraBold,
} from '@expo-google-fonts/plus-jakarta-sans';
import { AuthProvider, useAuth } from '../contexts/AuthContext';
import { VehicleIconProvider } from '../contexts/VehicleIconContext';
import { BiometricsPromptModal } from '../components/BiometricsPromptModal';
import { ThemeProvider, useTheme } from '../ui/theme/ThemeContext';
import { COLORS } from '../constants/theme';
import { api } from '../services/api';
import {
  clearPostponedTrackerTests,
  isTrackerTestPostponed,
} from '../services/trackerTestSession';
import Mapbox from '@rnmapbox/maps';

if (process.env.EXPO_PUBLIC_MAPBOX_TOKEN) {
  Mapbox.setAccessToken(process.env.EXPO_PUBLIC_MAPBOX_TOKEN);
}

if (Platform.OS === 'ios') {
  enableScreens(false);
}
enableFreeze(false);

function RootNavigation() {
  const { session, isLoading, refreshProfile } = useAuth();
  const { colors, themeName } = useTheme();
  const segments = useSegments();
  const router = useRouter();

  // Rastreia qual userId já teve o onboarding verificado NESTE ciclo de vida do app.
  // Resetamos para null quando a sessão vai a null (logout).
  // Isso garante que toda vez que o usuário faz login (senha ou biometria),
  // a verificação acontece — independente da rota em que o app estava.
  const lastCheckedUserIdRef = useRef<string | null>(null);
  const isCheckingRef = useRef(false);
  const [foregroundTick, setForegroundTick] = useState(0);

  // Re-checa /api/mobile/profile sempre que o app volta do segundo plano
  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        lastCheckedUserIdRef.current = null;
        setForegroundTick((n) => n + 1);
      }
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (isLoading) return;

    const currentSegment = segments[0] as string | undefined;
    const inAuth = currentSegment === '(auth)';
    const inOnboarding = currentSegment === 'onboarding';
    const inTrackerTest = currentSegment === 'tracker-test';
    const inTabs = currentSegment === '(tabs)';

    // ── Sem sessão: resetar e ir para login ────────────────────────────
    if (!session) {
      lastCheckedUserIdRef.current = null;
      isCheckingRef.current = false;
      clearPostponedTrackerTests();
      if (!inAuth) router.replace('/(auth)/login');
      return;
    }

    // ── Dentro do onboarding ou teste do rastreador: não interferir ───
    if (inOnboarding || inTrackerTest) return;

    const userId = session.user?.id;

    // ── Mesmo usuário já verificado e já está nas tabs: não checar de novo ──
    // (evita re-checar ao navegar entre Veículos / Manutenção / etc.)
    if (userId && lastCheckedUserIdRef.current === userId && inTabs) return;

    // ── Já tem uma chamada em andamento: aguardar ──────────────────────
    if (isCheckingRef.current) return;

    isCheckingRef.current = true;

    refreshProfile(session.access_token)
      .then((profile) => {
        if (!profile) {
          if (inAuth || currentSegment === 'index' || !currentSegment) {
            router.replace('/(tabs)/vehicles');
          }
          if (userId) lastCheckedUserIdRef.current = userId;
          return;
        }
        const hasPendingKm =
          Array.isArray(profile.vehicles_pending_km) &&
          profile.vehicles_pending_km.length > 0;
        const pendingTests = (profile.tracker_tests_pending ?? []).filter(
          (v) => !isTrackerTestPostponed(v.vehicle_id)
        );

        // Prioridade 1: desbloqueio pendente vem ANTES de qualquer outra tela
        if (profile.pending_unblock) {
          router.replace(
            `/tracker-test?vehicleId=${encodeURIComponent(profile.pending_unblock.vehicle_id)}&resumeUnblock=1`
          );
        } else if (profile.onboarding_required || profile.needs_nickname || hasPendingKm) {
          // Prioridade 2: apelido / quilometragem
          router.replace('/onboarding');
        } else if (pendingTests.length > 0) {
          // Prioridade 3: fila de testes do rastreador (após quilometragem)
          router.replace('/tracker-test');
        } else if (inAuth || currentSegment === 'index' || !currentSegment) {
          // Só empurra para vehicles se ainda estiver na tela de login/index
          router.replace('/(tabs)/vehicles');
        }

        if (userId) lastCheckedUserIdRef.current = userId;
      })
      .finally(() => {
        isCheckingRef.current = false;
      });
  }, [session, isLoading, segments, foregroundTick]);

  // Configura canal de alertas do Android e ouvinte de toque para direcionamento por data.kind
  useEffect(() => {
    if (Platform.OS === 'android') {
      Notifications.setNotificationChannelAsync('alerts', {
        name: 'Alertas do veículo',
        importance: Notifications.AndroidImportance.HIGH,
        sound: 'default',
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#FFCC00',
        enableLights: true,
        enableVibrate: true,
        showBadge: true,
      });
    }

    const handleNotificationRoute = (data?: Record<string, any>) => {
      if (!data) return;
      const kind = data.kind || data.type;
      const vehicleId = data.vehicle_id || data.vehicleId || data.id;

      if ((kind === 'vehicle' || kind === 'veiculo') && vehicleId) {
        router.push(`/vehicle/${vehicleId}`);
      } else if (kind === 'maintenance' || kind === 'manutencao') {
        router.push('/(tabs)/maintenance');
      } else if (
        kind === 'invoice' ||
        kind === 'invoices' ||
        kind === 'fatura' ||
        kind === 'faturas' ||
        kind === 'financeiro'
      ) {
        router.push('/(tabs)/invoices');
      } else if (vehicleId) {
        router.push(`/vehicle/${vehicleId}`);
      } else {
        router.push('/(tabs)/vehicles');
      }
    };

    // Caso o app tenha sido aberto ao tocar numa notificação quando estava fechado
    Notifications.getLastNotificationResponseAsync().then((response) => {
      if (response?.notification?.request?.content?.data) {
        handleNotificationRoute(response.notification.request.content.data as Record<string, any>);
      }
    });

    // Ao tocar na notificação com o app aberto ou minimizado
    const sub = Notifications.addNotificationResponseReceivedListener((response) => {
      if (response?.notification?.request?.content?.data) {
        handleNotificationRoute(response.notification.request.content.data as Record<string, any>);
      }
    });

    return () => {
      sub.remove();
    };
  }, [router]);

  if (isLoading) {
    return (
      <View style={[styles.loading, { backgroundColor: colors.roseBg }]}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }} collapsable={false}>
      <StatusBar style={themeName === 'dark' ? 'light' : 'dark'} />
      {Platform.OS === 'ios' ? (
        <Slot />
      ) : (
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: colors.background },
            animation: 'none',
            freezeOnBlur: false,
          }}
        >
          <Stack.Screen name="index" />
          <Stack.Screen name="onboarding" options={{ gestureEnabled: false }} />
          <Stack.Screen name="tracker-test" options={{ gestureEnabled: false }} />
          <Stack.Screen name="(auth)" />
          <Stack.Screen name="(tabs)" />
          <Stack.Screen
            name="vehicle/[id]/index"
            options={{ animation: 'slide_from_right' }}
          />
          <Stack.Screen
            name="vehicle/[id]/history"
            options={{ animation: 'slide_from_right' }}
          />
          <Stack.Screen name="+not-found" />
        </Stack>
      )}

      {/* Modal de ativação de biometria — aparece após primeiro login */}
      <BiometricsPromptModal />
    </View>
  );
}

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
    PlusJakartaSans_800ExtraBold,
  });

  if (!fontsLoaded) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </View>
    );
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <ThemeProvider>
          <AuthProvider>
            <VehicleIconProvider>
              <RootNavigation />
            </VehicleIconProvider>
          </AuthProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    backgroundColor: COLORS.black,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
