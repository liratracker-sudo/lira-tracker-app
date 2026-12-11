import { Platform } from 'react-native';
import { Slot, Stack } from 'expo-router';

export default function AuthLayout() {
  if (Platform.OS === 'ios') {
    return <Slot />;
  }
  return (
    <Stack screenOptions={{ headerShown: false, animation: 'none', freezeOnBlur: false }}>
      <Stack.Screen name="login" />
    </Stack>
  );
}
