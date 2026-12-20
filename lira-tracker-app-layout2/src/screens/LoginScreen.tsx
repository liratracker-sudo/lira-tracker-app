
import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Image, KeyboardAvoidingView, Platform, Pressable,
  ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useMemo } from 'react';
import { Palette } from '../theme/theme';
import { useTheme } from '../theme/ThemeContext';
import { LIST_BOTTOM_PADDING, MIN_TOUCH } from '../theme/theme';
import { MapMock } from '../components/MapMock';
import { vehicles } from '../data/mock';
import { PrimaryButton } from '../components/ui';

/**
 * Login animado (versão nativa leve da animação aprovada, sem vídeo embutido).
 * TOQUE (iOS): a animação/decoracão fica ATRÁS do formulário e com
 * pointerEvents="none"; os campos estão utilizáveis imediatamente, sem
 * esperar a animação. Com "Reduzir movimento" ligado, abre parado.
 */
export function LoginScreen({ onLogin }: { onLogin: () => void }) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const rise = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    let cancelled = false;
    AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (cancelled) return;
      if (reduce) { rise.setValue(1); return; }
      Animated.timing(rise, { toValue: 1, duration: 700, useNativeDriver: true }).start();
    });
    return () => { cancelled = true; };
  }, [rise]);

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}>
        {/* Topo: cidade/mapa claro + rota até o pino (decorativo) */}
        <View style={styles.hero}>
          <MapMock vehicles={vehicles.slice(0, 1)} height={230} route />
          <View pointerEvents="none" style={styles.heroFade} />
        </View>

        <Animated.View style={[styles.sheet, {
          opacity: rise,
          transform: [{ translateY: rise.interpolate({ inputRange: [0, 1], outputRange: [26, 0] }) }],
        }]}>
          <Image source={require('../../assets/logo-lira-tracker.png')} style={styles.logo} resizeMode="contain"
            accessibilityLabel="Lira Tracker" />
          <Text style={styles.title}>Bem-vindo de volta</Text>
          <Text style={styles.subtitle}>Seu veículo, sempre à vista.</Text>

          <View style={styles.field}>
            <Ionicons name="mail" size={20} color={colors.primary} />
            <TextInput style={styles.input} placeholder="E-mail" placeholderTextColor={colors.muted}
              value={email} onChangeText={setEmail} autoCapitalize="none" autoCorrect={false}
              keyboardType="email-address" textContentType="username" autoComplete="email"
              accessibilityLabel="E-mail" returnKeyType="next" />
          </View>

          <View style={styles.field}>
            <Ionicons name="lock-closed" size={20} color={colors.primary} />
            <TextInput style={styles.input} placeholder="Senha" placeholderTextColor={colors.muted}
              value={password} onChangeText={setPassword} secureTextEntry={!showPassword}
              textContentType="password" autoComplete="password"
              accessibilityLabel="Senha" returnKeyType="done" onSubmitEditing={onLogin} />
            <Pressable accessibilityRole="button" accessibilityLabel={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
              hitSlop={12} onPress={() => setShowPassword((s) => !s)} style={styles.eye}>
              <Ionicons name={showPassword ? 'eye-off' : 'eye'} size={22} color={colors.muted} />
            </Pressable>
          </View>

          <Pressable accessibilityRole="button" accessibilityLabel="Esqueci minha senha" hitSlop={10}
            onPress={() => {}} style={styles.forgot}>
            <Text style={styles.forgotText}>Esqueci minha senha</Text>
          </Pressable>

          <PrimaryButton label="Entrar" icon="arrow-forward" onPress={onLogin} />

          <Pressable accessibilityRole="button" accessibilityLabel="Entrar com biometria" hitSlop={8}
            onPress={onLogin} style={({ pressed }) => [styles.biometry, pressed && styles.pressed]}>
            <Ionicons name="finger-print" size={26} color={colors.primary} />
            <Text style={styles.biometryText}>Entrar com biometria</Text>
          </Pressable>

          <Text style={styles.footer}>Demonstração com dados fictícios</Text>
        </Animated.View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function createStyles(colors: Palette) {
  return StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.roseBg },
  content: { flexGrow: 1, paddingBottom: LIST_BOTTOM_PADDING },
  hero: { paddingHorizontal: 16, paddingTop: 12 },
  heroFade: { position: 'absolute', left: 16, right: 16, bottom: 0, height: 44,
    backgroundColor: colors.heroFade, borderBottomLeftRadius: 20, borderBottomRightRadius: 20 },
  sheet: { marginHorizontal: 16, marginTop: -18, backgroundColor: colors.sheet, borderRadius: 28, padding: 22,
    borderWidth: 1, borderColor: colors.border, gap: 14, zIndex: 2, elevation: 3,
    shadowColor: colors.shadow, shadowOpacity: 0.10, shadowRadius: 16, shadowOffset: { width: 0, height: 6 } },
  logo: { width: '82%', height: 92, alignSelf: 'center' },
  title: { fontSize: 24, fontWeight: '900', color: colors.text, textAlign: 'center' },
  subtitle: { fontSize: 15, color: colors.muted, textAlign: 'center', marginTop: -8 },
  field: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.input, borderWidth: 1,
    borderColor: colors.border, borderRadius: 16, paddingHorizontal: 14, minHeight: MIN_TOUCH + 8 },
  input: { flex: 1, fontSize: 16, color: colors.text, paddingVertical: 12 },
  eye: { width: MIN_TOUCH, height: MIN_TOUCH, alignItems: 'center', justifyContent: 'center' },
  forgot: { alignSelf: 'flex-end', minHeight: MIN_TOUCH, justifyContent: 'center', paddingHorizontal: 4 },
  forgotText: { color: colors.primary, fontWeight: '700' },
  biometry: { minHeight: MIN_TOUCH + 6, borderRadius: 16, backgroundColor: colors.input, borderWidth: 1,
    borderColor: colors.border, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  biometryText: { fontWeight: '700', color: colors.text, fontSize: 15 },
  footer: { textAlign: 'center', color: colors.muted, fontSize: 12 },
  pressed: { opacity: 0.75 },
  });
}
