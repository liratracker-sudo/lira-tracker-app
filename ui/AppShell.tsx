import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../contexts/AuthContext';
import { BillingBlockedCard, BillingBlockedInfo } from '../components/BillingBlockedCard';
import { MileageResponse, api } from '../services/api';
import { adaptVehicle } from './adapters';
import { useTheme } from './theme/ThemeContext';
import { ScreenName, Vehicle } from './types';
import { BottomMenu } from './components/BottomMenu';
import { HomeScreen } from './screens/HomeScreen';
import { VehiclesScreen } from './screens/VehiclesScreen';
import { MapScreen } from './screens/MapScreen';
import { VehicleDetailScreen } from './screens/VehicleDetailScreen';
import { InvoiceScreen } from './screens/InvoiceScreen';
import { AlertsScreen } from './screens/AlertsScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { MaintenanceScreen } from './screens/MaintenanceScreen';
import { RentalsScreen } from './screens/RentalsScreen';
import { ProfileScreen } from './screens/ProfileScreen';

const POLL_MS = 15_000;

export function AppShell({ initialScreen = 'inicio' }: { initialScreen?: ScreenName }) {
  const router = useRouter();
  const { colors, themeName } = useTheme();
  const { token, rentalsEnabled, signOut, markMainScreenReady, refreshProfile } = useAuth();

  const [screen, setScreen] = useState<ScreenName>(initialScreen);
  const [selectedVehicleId, setSelectedVehicleId] = useState<string | null>(null);
  const [mapFocusVehicleId, setMapFocusVehicleId] = useState<string | null>(null);
  const [maintenanceVehicleId, setMaintenanceVehicleId] = useState<string | null>(null);

  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [billingBlocked, setBillingBlocked] = useState<BillingBlockedInfo | null>(null);

  const [mileagePeriod, setMileagePeriod] = useState<'today' | 'week' | 'month'>('week');
  const [mileage, setMileage] = useState<MileageResponse | null>(null);
  const [mileageLoading, setMileageLoading] = useState(false);
  const [unreadAlerts, setUnreadAlerts] = useState(0);

  const appStateRef = useRef(AppState.currentState);
  const screenRef = useRef(screen);
  screenRef.current = screen;

  // Atualiza tela se uma notificação direcionou para outra rota dentro de (tabs)
  useEffect(() => {
    if (initialScreen && initialScreen !== screenRef.current) {
      if (initialScreen === 'locacoes' && !rentalsEnabled) return;
      setScreen(initialScreen);
    }
  }, [initialScreen, rentalsEnabled]);

  // Libera pedidos de permissão/biometria apenas após chegar na tela principal
  useEffect(() => {
    if (token) markMainScreenReady();
  }, [token, markMainScreenReady]);

  // Se locações forem desabilitadas enquanto estiver nessa tela, volta para início
  useEffect(() => {
    if (!rentalsEnabled && screen === 'locacoes') {
      setScreen('inicio');
    }
  }, [rentalsEnabled, screen]);

  const loadVehicles = useCallback(
    async (opts?: { silent?: boolean; refresh?: boolean }) => {
      if (!token) return;
      if (opts?.refresh) setRefreshing(true);
      else if (!opts?.silent) setLoading(true);
      try {
        const list = await api.getVehicles(token);
        const adapted = list.map(adaptVehicle);
        setVehicles(adapted);
        setBillingBlocked(null);
        setError(null);
      } catch (err: any) {
        if (err?.status === 402 || err?.code === 'billing_blocked') {
          setBillingBlocked({
            message: err?.message,
            paymentUrl: err?.paymentUrl,
            supportPhone: err?.supportPhone,
            supportEmail: err?.supportEmail,
            companyName: err?.companyName,
          });
          setError(null);
        } else if (!opts?.silent || vehicles.length === 0) {
          setError(err?.message || 'Não foi possível carregar os veículos. Verifique sua conexão.');
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [token, vehicles.length]
  );

  const loadMileage = useCallback(
    async (period: 'today' | 'week' | 'month') => {
      if (!token) return;
      setMileageLoading(true);
      try {
        const res = await api.getMileage(token, period);
        setMileage(res);
      } catch {
        // Não bloqueia a home se o cálculo de km oscilar
      } finally {
        setMileageLoading(false);
      }
    },
    [token]
  );

  const loadUnreadAlerts = useCallback(async () => {
    if (!token) return;
    try {
      const res = await api.getAlerts(token, 'today');
      setUnreadAlerts(res.unread_count);
    } catch {
      // non-fatal
    }
  }, [token]);

  useEffect(() => {
    if (!token) return;
    void loadVehicles();
    void loadMileage(mileagePeriod);
    void loadUnreadAlerts();
  }, [token]);

  useEffect(() => {
    if (!token) return;
    void loadMileage(mileagePeriod);
  }, [mileagePeriod, token, loadMileage]);

  // Atualização em tempo real (15s) somente quando o app está em primeiro plano
  useEffect(() => {
    if (!token) return;
    const timer = setInterval(() => {
      if (appStateRef.current === 'active') {
        void loadVehicles({ silent: true });
      }
    }, POLL_MS);

    const sub = AppState.addEventListener('change', (next) => {
      const prev = appStateRef.current;
      appStateRef.current = next;
      if (prev !== 'active' && next === 'active') {
        void loadVehicles({ silent: true });
        void loadUnreadAlerts();
        void refreshProfile(token);
      }
    });

    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, [token, loadVehicles, loadUnreadAlerts, refreshProfile]);

  const navigate = useCallback(
    (next: ScreenName) => {
      if (next === 'locacoes' && !rentalsEnabled) return;
      if (next !== 'mapa') setMapFocusVehicleId(null);
      setScreen(next);
    },
    [rentalsEnabled]
  );

  const openVehicle = useCallback((v: Vehicle) => {
    setSelectedVehicleId(v.id);
    setScreen('detalhe');
  }, []);

  const handleViewVehicleOnMap = useCallback((vehicleId: string | null | undefined) => {
    setMapFocusVehicleId(vehicleId ?? null);
    setScreen('mapa');
  }, []);

  const handleOpenMaintenance = useCallback((vehicleId: string) => {
    setMaintenanceVehicleId(vehicleId);
    setScreen('manutencao');
  }, []);

  const handleOpenTrackerTest = useCallback(
    (vehicleId?: string) => {
      if (vehicleId) {
        router.push(`/tracker-test?vehicleId=${encodeURIComponent(vehicleId)}&manual=1`);
      } else {
        router.push('/tracker-test');
      }
    },
    [router]
  );

  const handleRefreshAll = useCallback(() => {
    void loadVehicles({ refresh: true });
    void loadMileage(mileagePeriod);
    void loadUnreadAlerts();
    if (token) void refreshProfile(token);
  }, [loadVehicles, loadMileage, mileagePeriod, loadUnreadAlerts, refreshProfile, token]);

  const handleLogout = useCallback(async () => {
    await signOut();
  }, [signOut]);

  const selectedVehicle = useMemo(
    () =>
      vehicles.find((v) => v.id === selectedVehicleId) ??
      vehicles[0] ??
      null,
    [vehicles, selectedVehicleId]
  );

  const kmTodayForSelected =
    selectedVehicle && mileage?.km_today_by_vehicle
      ? (mileage.km_today_by_vehicle[selectedVehicle.id] ?? null)
      : null;

  const blockedOutsideInvoices = Boolean(billingBlocked && screen !== 'fatura' && screen !== 'perfil');

  return (
    <SafeAreaView
      style={[styles.root, { backgroundColor: colors.background }]}
      edges={['top', 'left', 'right']}
    >
      <StatusBar style={themeName === 'dark' ? 'light' : 'dark'} />
      <View style={styles.body}>
        {blockedOutsideInvoices && billingBlocked ? (
          <BillingBlockedCard
            info={billingBlocked}
            onViewInvoices={() => setScreen('fatura')}
            onRetry={() => loadVehicles({ refresh: true })}
          />
        ) : (
          <>
            {screen === 'inicio' && (
              <HomeScreen
                vehicles={vehicles}
                loading={loading}
                refreshing={refreshing}
                error={error}
                onRefresh={handleRefreshAll}
                mileage={mileage}
                mileageLoading={mileageLoading}
                mileagePeriod={mileagePeriod}
                onChangeMileagePeriod={setMileagePeriod}
                unreadAlerts={unreadAlerts}
                navigate={navigate}
                openVehicle={openVehicle}
                onOpenTrackerTest={handleOpenTrackerTest}
              />
            )}
            {screen === 'veiculos' && (
              <VehiclesScreen
                vehicles={vehicles}
                loading={loading}
                refreshing={refreshing}
                error={error}
                onRefresh={handleRefreshAll}
                unreadAlerts={unreadAlerts}
                navigate={navigate}
                openVehicle={openVehicle}
              />
            )}
            {screen === 'mapa' && (
              <MapScreen
                vehicles={vehicles}
                refreshing={refreshing}
                error={error}
                onRefresh={handleRefreshAll}
                focusVehicleId={mapFocusVehicleId}
                openVehicle={openVehicle}
              />
            )}
            {screen === 'detalhe' && selectedVehicle ? (
              <VehicleDetailScreen
                vehicle={selectedVehicle}
                kmToday={kmTodayForSelected}
                navigate={navigate}
                onOpenMaintenance={handleOpenMaintenance}
                onOpenTrackerTest={handleOpenTrackerTest}
                onVehicleChanged={() => loadVehicles({ silent: true })}
              />
            ) : null}
            {screen === 'fatura' && <InvoiceScreen />}
            {screen === 'alertas' && (
              <AlertsScreen navigate={navigate} onUnreadChange={setUnreadAlerts} />
            )}
            {screen === 'ajustes' && <SettingsScreen navigate={navigate} />}
            {screen === 'manutencao' && (
              <MaintenanceScreen
                initialVehicleId={maintenanceVehicleId}
                fleetVehicles={vehicles}
                navigate={navigate}
              />
            )}
            {screen === 'locacoes' && rentalsEnabled && (
              <RentalsScreen
                navigate={navigate}
                onViewVehicleOnMap={handleViewVehicleOnMap}
              />
            )}
            {screen === 'perfil' && (
              <ProfileScreen navigate={navigate} onLogout={handleLogout} />
            )}
          </>
        )}
      </View>
      <BottomMenu current={screen} onNavigate={navigate} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  body: { flex: 1 },
});
