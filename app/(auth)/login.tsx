import React from 'react';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LoginScreen } from '../../ui/screens/LoginScreen';
import { useTheme } from '../../ui/theme/ThemeContext';

export default function LoginRoute() {
  const { colors, themeName } = useTheme();
  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: colors.roseBg }}
      edges={['top', 'left', 'right', 'bottom']}
    >
      <StatusBar style={themeName === 'dark' ? 'light' : 'dark'} />
      <LoginScreen />
    </SafeAreaView>
  );
}
