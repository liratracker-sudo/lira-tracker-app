
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { ThemeProvider, useTheme } from './src/theme/ThemeContext';
import { account, vehicles } from './src/data/mock';
import { ScreenName, Vehicle } from './src/data/types';
import { BottomMenu } from './src/components/BottomMenu';
import { LoginScreen } from './src/screens/LoginScreen';
import { HomeScreen } from './src/screens/HomeScreen';
import { VehiclesScreen } from './src/screens/VehiclesScreen';
import { VehicleDetailScreen } from './src/screens/VehicleDetailScreen';
import { MapScreen } from './src/screens/MapScreen';
import { InvoiceScreen } from './src/screens/InvoiceScreen';
import { AlertsScreen } from './src/screens/AlertsScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { MaintenanceScreen } from './src/screens/MaintenanceScreen';
import { RentalsScreen } from './src/screens/RentalsScreen';
import { ProfileScreen } from './src/screens/ProfileScreen';

/**
 * Navegação por estado (sem biblioteca extra): uma tela por vez, menu inferior
 * no fluxo abaixo do conteúdo. Isso elimina overlays de navegação cobrindo
 * toques no iOS e mantém o projeto simples de compilar.
 * Locações só entra se account.rentalsEnabled (habilitada no painel/API).
 */
export default function App() {
  return (
    <ThemeProvider>
      <AppShell />
    </ThemeProvider>
  );
}

function AppShell() {
  const { colors, themeName } = useTheme();
  const [screen, setScreen] = useState<ScreenName>('login');
  const [selected, setSelected] = useState<Vehicle>(vehicles[0]);

  const navigate = (next: ScreenName) => {
    if (next === 'locacoes' && !account.rentalsEnabled) return; // menu nem existe sem habilitação
    setScreen(next);
  };
  const openVehicle = (vehicle: Vehicle) => { setSelected(vehicle); setScreen('detalhe'); };

  return (
    <SafeAreaProvider>
      <SafeAreaView style={[styles.root, { backgroundColor: colors.background }]} edges={['top', 'left', 'right']}>
        <StatusBar style={themeName === 'dark' ? 'light' : 'dark'} />
        <View style={styles.body}>
          {screen === 'login' && <LoginScreen onLogin={() => setScreen('inicio')} />}
          {screen === 'inicio' && <HomeScreen navigate={navigate} openVehicle={openVehicle} />}
          {screen === 'veiculos' && <VehiclesScreen navigate={navigate} openVehicle={openVehicle} />}
          {screen === 'detalhe' && <VehicleDetailScreen vehicle={selected} navigate={navigate} />}
          {screen === 'mapa' && <MapScreen navigate={navigate} openVehicle={openVehicle} />}
          {screen === 'fatura' && <InvoiceScreen />}
          {screen === 'alertas' && <AlertsScreen navigate={navigate} />}
          {screen === 'ajustes' && <SettingsScreen navigate={navigate} />}
          {screen === 'manutencao' && <MaintenanceScreen navigate={navigate} />}
          {screen === 'locacoes' && account.rentalsEnabled && <RentalsScreen navigate={navigate} />}
          {screen === 'perfil' && <ProfileScreen navigate={navigate} onLogout={() => setScreen('login')} />}
        </View>
        {screen !== 'login' ? <BottomMenu current={screen} onNavigate={navigate} /> : null}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  body: { flex: 1 },
});
