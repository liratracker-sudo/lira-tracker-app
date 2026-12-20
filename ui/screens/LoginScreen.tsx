import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Alert,
  Animated,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { useAuth, KEYS } from '../../contexts/AuthContext';
import { Palette, LIST_BOTTOM_PADDING, MIN_TOUCH } from '../theme/theme';
import { useTheme } from '../theme/ThemeContext';
import { DecorativeHeroMap } from '../components/DecorativeHeroMap';
import { GhostButton, PrimaryButton } from '../components/ui';

function translateLoginError(err: any): string {
  const msg = String(err?.message ?? '').toLowerCase();
  if (msg.includes('invalid login credentials') || msg.includes('invalid credentials')) {
    return 'E-mail ou senha incorretos. Verifique e tente novamente.';
  }
  if (msg.includes('email not confirmed')) {
    return 'Seu e-mail ainda não foi confirmado. Verifique sua caixa de entrada.';
  }
  if (msg.includes('network') || msg.includes('fetch') || msg.includes('tempo limite')) {
    return 'Sem conexão com o servidor. Verifique sua internet e tente novamente.';
  }
  return err?.message || 'Não foi possível entrar. Tente novamente.';
}

export function LoginScreen({ onLoggedIn }: { onLoggedIn?: () => void }) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const {
    signIn,
    forgotPassword,
    biometricsAvailable,
    biometricsEnabled,
    signInWithBiometrics,
  } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [bioLoading, setBioLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [forgotOpen, setForgotOpen] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetLoading, setResetLoading] = useState(false);
  const [resetDone, setResetDone] = useState(false);

  const rise = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    AsyncStorage.getItem(KEYS.SAVED_EMAIL)
      .then((saved) => {
        if (saved) setEmail(saved);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    let cancelled = false;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((reduce) => {
        if (cancelled) return;
        if (reduce) {
          rise.setValue(1);
          return;
        }
        Animated.timing(rise, { toValue: 1, duration: 700, useNativeDriver: true }).start();
      })
      .catch(() => {
        if (!cancelled) rise.setValue(1);
      });
    return () => {
      cancelled = true;
    };
  }, [rise]);

  const handleLogin = async () => {
    if (loading) return;
    Keyboard.dismiss();
    const cleanEmail = email.trim();
    if (!cleanEmail || !password) {
      setErrorMsg('Informe seu e-mail e sua senha para entrar.');
      return;
    }
    setErrorMsg(null);
    setLoading(true);
    try {
      await signIn(cleanEmail, password, true);
      onLoggedIn?.();
    } catch (err: any) {
      setErrorMsg(translateLoginError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleBiometrics = async () => {
    if (bioLoading || loading) return;
    Keyboard.dismiss();
    setErrorMsg(null);
    setBioLoading(true);
    try {
      const res = await signInWithBiometrics();
      if (res.ok) {
        onLoggedIn?.();
      } else if (res.notConfigured) {
        Alert.alert(
          'Biometria não ativada',
          'Entre primeiro com e-mail e senha para ativar o acesso por biometria neste aparelho.'
        );
      } else if (res.invalidCredentials) {
        setErrorMsg('Sua senha foi alterada. Entre novamente com e-mail e senha.');
      } else if (!res.cancelled) {
        setErrorMsg('Não foi possível validar sua biometria. Tente novamente.');
      }
    } finally {
      setBioLoading(false);
    }
  };

  const handleSendReset = async () => {
    const clean = resetEmail.trim();
    if (!clean) {
      Alert.alert('E-mail obrigatório', 'Digite o e-mail da sua conta.');
      return;
    }
    setResetLoading(true);
    try {
      await forgotPassword(clean);
      setResetDone(true);
    } catch (err: any) {
      Alert.alert('Erro', translateLoginError(err));
    } finally {
      setResetLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View pointerEvents="none" style={styles.hero}>
          <DecorativeHeroMap height={220} />
          <View style={styles.heroFade} />
        </View>

        <Animated.View
          style={[
            styles.sheet,
            {
              opacity: rise,
              transform: [{ translateY: rise.interpolate({ inputRange: [0, 1], outputRange: [26, 0] }) }],
            },
          ]}
        >
          <Image
            source={require('../../assets/logo-lira-tracker.png')}
            style={styles.logo}
            resizeMode="contain"
            accessibilityLabel="Logo"
          />
          <Text style={styles.title}>Bem-vindo de volta</Text>
          <Text style={styles.subtitle}>Seu veículo, sempre à vista.</Text>

          {errorMsg ? (
            <View style={styles.errorBanner}>
              <Ionicons name="alert-circle" size={18} color={colors.primary} />
              <Text style={styles.errorText}>{errorMsg}</Text>
            </View>
          ) : null}

          <View style={styles.field}>
            <Ionicons name="mail" size={20} color={colors.primary} />
            <TextInput
              style={styles.input}
              placeholder="E-mail"
              placeholderTextColor={colors.muted}
              value={email}
              onChangeText={(t) => {
                setEmail(t);
                if (errorMsg) setErrorMsg(null);
              }}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              textContentType="username"
              autoComplete="email"
              accessibilityLabel="E-mail"
              returnKeyType="next"
            />
          </View>

          <View style={styles.field}>
            <Ionicons name="lock-closed" size={20} color={colors.primary} />
            <TextInput
              style={styles.input}
              placeholder="Senha"
              placeholderTextColor={colors.muted}
              value={password}
              onChangeText={(t) => {
                setPassword(t);
                if (errorMsg) setErrorMsg(null);
              }}
              secureTextEntry={!showPassword}
              textContentType="password"
              autoComplete="password"
              accessibilityLabel="Senha"
              returnKeyType="done"
              onSubmitEditing={handleLogin}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
              hitSlop={12}
              onPress={() => setShowPassword((s) => !s)}
              style={styles.eye}
            >
              <Ionicons name={showPassword ? 'eye-off' : 'eye'} size={22} color={colors.muted} />
            </Pressable>
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Esqueci minha senha"
            hitSlop={10}
            onPress={() => {
              setResetEmail(email.trim());
              setResetDone(false);
              setForgotOpen(true);
            }}
            style={styles.forgot}
          >
            <Text style={styles.forgotText}>Esqueci minha senha</Text>
          </Pressable>

          <PrimaryButton
            label="Entrar"
            icon="arrow-forward"
            loading={loading}
            disabled={loading || bioLoading}
            onPress={handleLogin}
          />

          {biometricsAvailable && biometricsEnabled ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Entrar com biometria"
              hitSlop={8}
              disabled={loading || bioLoading}
              onPress={handleBiometrics}
              style={({ pressed }) => [styles.biometry, pressed && styles.pressed]}
            >
              <Ionicons name="finger-print" size={26} color={colors.primary} />
              <Text style={styles.biometryText}>
                {bioLoading ? 'Validando...' : 'Entrar com biometria'}
              </Text>
            </Pressable>
          ) : null}
        </Animated.View>
      </ScrollView>

      <Modal
        visible={forgotOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setForgotOpen(false)}
      >
        <View style={styles.modalRoot}>
          <Pressable
            accessibilityLabel="Fechar recuperação de senha"
            style={styles.backdrop}
            onPress={() => setForgotOpen(false)}
          />
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Recuperar senha</Text>
            {resetDone ? (
              <>
                <Text style={styles.modalText}>
                  Se o e-mail informado estiver cadastrado, enviamos um link para redefinir sua senha.
                </Text>
                <PrimaryButton label="Entendi" onPress={() => setForgotOpen(false)} />
              </>
            ) : (
              <>
                <Text style={styles.modalText}>
                  Informe seu e-mail cadastrado para receber as instruções de redefinição.
                </Text>
                <View style={styles.field}>
                  <Ionicons name="mail" size={20} color={colors.primary} />
                  <TextInput
                    style={styles.input}
                    placeholder="seu@email.com"
                    placeholderTextColor={colors.muted}
                    value={resetEmail}
                    onChangeText={setResetEmail}
                    autoCapitalize="none"
                    autoCorrect={false}
                    keyboardType="email-address"
                    accessibilityLabel="E-mail para recuperação"
                  />
                </View>
                <PrimaryButton
                  label="Enviar link"
                  icon="send"
                  loading={resetLoading}
                  onPress={handleSendReset}
                />
                <GhostButton label="Cancelar" onPress={() => setForgotOpen(false)} />
              </>
            )}
          </View>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}

function createStyles(colors: Palette) {
  return StyleSheet.create({
    flex: { flex: 1, backgroundColor: colors.roseBg },
    content: { flexGrow: 1, paddingBottom: LIST_BOTTOM_PADDING },
    hero: { paddingHorizontal: 16, paddingTop: 12 },
    heroFade: {
      position: 'absolute',
      left: 16,
      right: 16,
      bottom: 0,
      height: 44,
      backgroundColor: colors.heroFade,
      borderBottomLeftRadius: 20,
      borderBottomRightRadius: 20,
    },
    sheet: {
      marginHorizontal: 16,
      marginTop: -18,
      backgroundColor: colors.sheet,
      borderRadius: 28,
      padding: 22,
      borderWidth: 1,
      borderColor: colors.border,
      gap: 14,
      zIndex: 2,
      elevation: 3,
      shadowColor: colors.shadow,
      shadowOpacity: 0.1,
      shadowRadius: 16,
      shadowOffset: { width: 0, height: 6 },
    },
    logo: { width: '82%', height: 92, alignSelf: 'center' },
    title: { fontSize: 24, fontWeight: '900', color: colors.text, textAlign: 'center' },
    subtitle: { fontSize: 15, color: colors.muted, textAlign: 'center', marginTop: -8 },
    errorBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      backgroundColor: colors.primarySoft,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: colors.border,
      paddingHorizontal: 12,
      paddingVertical: 10,
    },
    errorText: { flex: 1, color: colors.primary, fontSize: 13.5, fontWeight: '700' },
    field: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      backgroundColor: colors.input,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 16,
      paddingHorizontal: 14,
      minHeight: MIN_TOUCH + 8,
    },
    input: { flex: 1, fontSize: 16, color: colors.text, paddingVertical: 12 },
    eye: { width: MIN_TOUCH, height: MIN_TOUCH, alignItems: 'center', justifyContent: 'center' },
    forgot: { alignSelf: 'flex-end', minHeight: MIN_TOUCH, justifyContent: 'center', paddingHorizontal: 4 },
    forgotText: { color: colors.primary, fontWeight: '700' },
    biometry: {
      minHeight: MIN_TOUCH + 6,
      borderRadius: 16,
      backgroundColor: colors.input,
      borderWidth: 1,
      borderColor: colors.border,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 10,
    },
    biometryText: { fontWeight: '700', color: colors.text, fontSize: 15 },
    pressed: { opacity: 0.75 },
    modalRoot: { flex: 1, justifyContent: 'center', padding: 22 },
    backdrop: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: colors.backdrop,
    },
    modalCard: {
      backgroundColor: colors.card,
      borderRadius: 24,
      padding: 22,
      gap: 14,
      zIndex: 2,
      elevation: 6,
      borderWidth: 1,
      borderColor: colors.border,
    },
    modalTitle: { fontSize: 21, fontWeight: '900', color: colors.text },
    modalText: { fontSize: 15, lineHeight: 22, color: colors.muted },
  });
}
