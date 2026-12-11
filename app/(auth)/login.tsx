import React, {
  useState,
  useEffect,
  useRef,
  useCallback,
} from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  ActivityIndicator,
  Animated,
  Dimensions,
  Image,
  Keyboard,
} from 'react-native';
import { ConfirmDialog, ConfirmDialogType } from '../../components/ConfirmDialog';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  Mail,
  Lock,
  Eye,
  EyeOff,
  ArrowRight,
  Fingerprint,
  ShieldCheck,
} from 'lucide-react-native';
import { COLORS, FONTS } from '../../constants/theme';
import { useAuth } from '../../contexts/AuthContext';

const { width: SW, height: SH } = Dimensions.get('window');

// ─── Onda SVG simulada com Views ───────────────────────────────────────
function ThemeWaves() {
  return (
    <>
      {/* Onda grande — fundo */}
      <View style={waveStyles.waveLarge} />
      {/* Onda média */}
      <View style={waveStyles.waveMid} />
      {/* Onda pequena — frente */}
      <View style={waveStyles.waveSmall} />
      {/* Brilho central */}
      <View style={waveStyles.glow} />
    </>
  );
}

export default function LoginScreen() {
  const insets = useSafeAreaInsets();
  const {
    signIn,
    signInWithBiometrics,
    tryAutoLogin,
    forgotPassword,
    biometricsAvailable,
    biometricsEnabled,
    isLoading: authLoading,
  } = useAuth();

  const [email, setEmail]           = useState('');
  const [password, setPassword]     = useState('');
  const [showPass, setShowPass]     = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [loading, setLoading]       = useState(false);
  const [bioLoading, setBioLoading] = useState(false);
  const [errorMsg, setErrorMsg]     = useState<string | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<{
    visible: boolean;
    type: ConfirmDialogType;
    title: string;
    description: string;
    confirmText?: string;
    singleButton?: boolean;
    onConfirm?: () => Promise<void>;
  }>({
    visible: false,
    type: 'aviso',
    title: '',
    description: '',
  });

  // Animação de entrada do cartão
  const cardAnim = useRef(new Animated.Value(60)).current;
  const cardOpacity = useRef(new Animated.Value(0)).current;

  // ScrollView ref para rolagem programática ao focar nos campos
  const scrollViewRef = useRef<ScrollView>(null);

  // Animação do logo ao abrir/fechar o teclado (180px -> 80px)
  const logoWidthAnim = useRef(new Animated.Value(180)).current;
  const logoHeightAnim = useRef(new Animated.Value(72)).current;
  const logoMarginAnim = useRef(new Animated.Value(16)).current;

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const showSub = Keyboard.addListener(showEvent, () => {
      Animated.parallel([
        Animated.timing(logoWidthAnim, {
          toValue: 80,
          duration: 220,
          useNativeDriver: false,
        }),
        Animated.timing(logoHeightAnim, {
          toValue: 32,
          duration: 220,
          useNativeDriver: false,
        }),
        Animated.timing(logoMarginAnim, {
          toValue: 6,
          duration: 220,
          useNativeDriver: false,
        }),
      ]).start();
    });

    const hideSub = Keyboard.addListener(hideEvent, () => {
      Animated.parallel([
        Animated.timing(logoWidthAnim, {
          toValue: 180,
          duration: 220,
          useNativeDriver: false,
        }),
        Animated.timing(logoHeightAnim, {
          toValue: 72,
          duration: 220,
          useNativeDriver: false,
        }),
        Animated.timing(logoMarginAnim, {
          toValue: 16,
          duration: 220,
          useNativeDriver: false,
        }),
      ]).start();
    });

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  const handleEmailFocus = () => {
    setTimeout(() => {
      scrollViewRef.current?.scrollTo({ y: 60, animated: true });
    }, 120);
  };

  const handlePasswordFocus = () => {
    setTimeout(() => {
      scrollViewRef.current?.scrollTo({ y: 130, animated: true });
    }, 120);
  };

  useEffect(() => {
    Animated.parallel([
      Animated.timing(cardAnim, {
        toValue: 0,
        duration: 500,
        delay: 200,
        useNativeDriver: true,
      }),
      Animated.timing(cardOpacity, {
        toValue: 1,
        duration: 500,
        delay: 200,
        useNativeDriver: true,
      }),
    ]).start();
  }, []);

  // Carrega e-mail salvo
  useEffect(() => {
    (async () => {
      const savedEmail = await AsyncStorage.getItem('@lira_saved_email');
      const savedRem   = await AsyncStorage.getItem('@lira_remember_me');
      if (savedEmail)         setEmail(savedEmail);
      if (savedRem !== null)  setRememberMe(savedRem === 'true');
    })();
  }, []);

  // Auto-login via biometria na abertura
  useEffect(() => {
    if (!authLoading && biometricsEnabled) {
      (async () => {
        setBioLoading(true);
        const res = await tryAutoLogin();
        if (!res.ok && res.invalidCredentials) {
          setConfirmDialog({
            visible: true,
            type: 'aviso',
            title: 'Senha alterada',
            description:
              'Sua senha foi alterada. Faça login com sua senha atual para reativar a biometria.',
            singleButton: true,
          });
        }
        setBioLoading(false);
      })();
    }
  }, [authLoading, biometricsEnabled]);

  // ── Handlers ──────────────────────────────────────────────────────
  const handleLogin = async () => {
    if (!email.trim() || !password) {
      setErrorMsg('Preencha o e-mail e a senha.');
      return;
    }
    Keyboard.dismiss();
    setErrorMsg(null);
    setLoading(true);
    try {
      await signIn(email, password, rememberMe);
    } catch (err: any) {
      const raw = err?.message ?? '';
      if (raw.includes('Invalid login credentials')) {
        setErrorMsg('E-mail ou senha incorretos.');
      } else if (raw.includes('Email not confirmed')) {
        setErrorMsg('Confirme seu e-mail antes de entrar.');
      } else {
        setErrorMsg(raw || 'Falha na autenticação. Tente novamente.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleBiometric = async () => {
    setErrorMsg(null);
    setBioLoading(true);
    try {
      const res = await signInWithBiometrics();
      if (!res.ok) {
        if (res.invalidCredentials) {
          setConfirmDialog({
            visible: true,
            type: 'aviso',
            title: 'Senha alterada',
            description:
              'Sua senha foi alterada. Faça login com sua senha atual para reativar a biometria.',
            singleButton: true,
          });
        } else if (res.notConfigured) {
          setConfirmDialog({
            visible: true,
            type: 'aviso',
            title: 'Biometria não configurada',
            description:
              'Faça login com e-mail e senha primeiro. Depois ative a biometria na janela que aparecerá.',
            singleButton: true,
          });
        }
      }
    } finally {
      setBioLoading(false);
    }
  };

  const handleForgotPassword = () => {
    if (!email.trim()) {
      setConfirmDialog({
        visible: true,
        type: 'aviso',
        title: 'Recuperar senha',
        description:
          'Digite seu e-mail no campo acima e toque em "Esqueceu a senha?" novamente.',
        singleButton: true,
      });
      return;
    }

    setConfirmDialog({
      visible: true,
      type: 'aviso',
      title: 'Recuperar senha?',
      description: `Enviar link de redefinição para:\n${email.trim()}?`,
      confirmText: 'Enviar link',
      onConfirm: async () => {
        try {
          await forgotPassword(email);
        } catch (err: any) {
          throw new Error(err.message || 'Não foi possível enviar o e-mail.');
        }
      },
    });
  };

  const showBiometricButton = biometricsAvailable && biometricsEnabled;

  return (
    <View style={styles.root}>
      {/* ── Fundo escuro + ondas vermelhas ── */}
      <View style={styles.bgDark} />
      <ThemeWaves />

      {/* ── Formulário e Logo envolvidos em KeyboardAvoidingView ── */}
      <KeyboardAvoidingView
        style={styles.kav}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          ref={scrollViewRef}
          contentContainerStyle={[
            styles.scroll,
            {
              paddingTop: Math.max(insets.top, 20) + 12,
              paddingBottom: Math.max(insets.bottom + 16, 24),
            },
          ]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* ── Logo superior oficial animado (diminui para 80px com teclado aberto) ── */}
          <View style={styles.logoSection} pointerEvents="none">
            <Animated.Image
              source={require('../assets/logo-lira.png')}
              style={[
                styles.logoImage,
                {
                  width: logoWidthAnim,
                  height: logoHeightAnim,
                  marginBottom: logoMarginAnim,
                },
              ]}
              resizeMode="contain"
            />
          </View>

          <Animated.View
            style={[
              styles.card,
              {
                transform: [{ translateY: cardAnim }],
                opacity: cardOpacity,
              },
            ]}
          >
            {/* Título do cartão */}
            <Text style={styles.cardTitle}>Bem-vindo de volta</Text>
            <Text style={styles.cardSubtitle}>
              Acesse sua conta para continuar
            </Text>

            {/* Erro */}
            {errorMsg && (
              <View style={styles.errorBox}>
                <Text style={styles.errorText}>{errorMsg}</Text>
              </View>
            )}

            {/* Campo E-mail */}
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>E-mail</Text>
              <View style={styles.inputWrap}>
                <Mail size={18} color="#9CA3AF" style={styles.inputIcon} />
                <TextInput
                  style={styles.input}
                  placeholder="seu@email.com"
                  placeholderTextColor="#9CA3AF"
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  returnKeyType="next"
                  onFocus={handleEmailFocus}
                  value={email}
                  onChangeText={setEmail}
                />
              </View>
            </View>

            {/* Campo Senha */}
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Senha</Text>
              <View style={styles.inputWrap}>
                <Lock size={18} color="#9CA3AF" style={styles.inputIcon} />
                <TextInput
                  style={styles.input}
                  placeholder="Sua senha"
                  placeholderTextColor="#9CA3AF"
                  secureTextEntry={!showPass}
                  returnKeyType="done"
                  onFocus={handlePasswordFocus}
                  onSubmitEditing={handleLogin}
                  value={password}
                  onChangeText={setPassword}
                />
                <TouchableOpacity
                  onPress={() => setShowPass(!showPass)}
                  style={styles.eyeBtn}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                >
                  {showPass ? (
                    <EyeOff size={18} color="#9CA3AF" />
                  ) : (
                    <Eye size={18} color="#9CA3AF" />
                  )}
                </TouchableOpacity>
              </View>
            </View>

            {/* Lembrar-me + Esqueceu a senha */}
            <View style={styles.optionsRow}>
              <TouchableOpacity
                style={styles.rememberRow}
                activeOpacity={0.75}
                onPress={() => setRememberMe(!rememberMe)}
              >
                <View
                  style={[
                    styles.checkbox,
                    rememberMe && styles.checkboxOn,
                  ]}
                >
                  {rememberMe && (
                    <Text style={styles.checkboxMark}>✓</Text>
                  )}
                </View>
                <Text style={styles.rememberText}>Lembrar-me</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={handleForgotPassword}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Text style={styles.forgotText}>Esqueceu a senha?</Text>
              </TouchableOpacity>
            </View>

            {/* Botão Entrar */}
            <TouchableOpacity
              style={[styles.enterBtn, loading && styles.enterBtnDisabled]}
              activeOpacity={0.85}
              onPress={handleLogin}
              disabled={loading}
            >
              {loading ? (
                <ActivityIndicator color={COLORS.onPrimary} size="small" />
              ) : (
                <>
                  <Text style={styles.enterBtnText}>Entrar</Text>
                  <ArrowRight
                    size={20}
                    color={COLORS.onPrimary}
                    strokeWidth={2.5}
                  />
                </>
              )}
            </TouchableOpacity>

            {/* Divisor ou */}
            {showBiometricButton && (
              <>
                <View style={styles.divider}>
                  <View style={styles.dividerLine} />
                  <Text style={styles.dividerText}>ou</Text>
                  <View style={styles.dividerLine} />
                </View>

                {/* Botão Entrar com biometria */}
                <TouchableOpacity
                  style={styles.bioBtn}
                  activeOpacity={0.8}
                  onPress={handleBiometric}
                  disabled={bioLoading}
                >
                  {bioLoading ? (
                    <ActivityIndicator
                      size="small"
                      color={COLORS.primary}
                    />
                  ) : (
                    <Fingerprint size={22} color={COLORS.primary} />
                  )}
                  <Text style={styles.bioBtnText}>
                    Entrar com biometria
                  </Text>
                </TouchableOpacity>
              </>
            )}

            {/* Rodapé de segurança */}
            <View style={styles.secureRow}>
              <ShieldCheck size={14} color="#10B981" />
              <Text style={styles.secureText}>Conexão segura</Text>
            </View>
          </Animated.View>
        </ScrollView>
      </KeyboardAvoidingView>

      <ConfirmDialog
        visible={confirmDialog.visible}
        type={confirmDialog.type}
        title={confirmDialog.title}
        description={confirmDialog.description}
        confirmText={confirmDialog.confirmText}
        singleButton={confirmDialog.singleButton}
        onConfirm={confirmDialog.onConfirm}
        onCancel={() =>
          setConfirmDialog((prev) => ({ ...prev, visible: false }))
        }
      />
    </View>
  );
}

// ─── Estilos das ondas ─────────────────────────────────────────────────
const waveStyles = StyleSheet.create({
  waveLarge: {
    position: 'absolute',
    top: -SW * 0.55,
    left: -SW * 0.3,
    width: SW * 1.6,
    height: SW * 1.6,
    borderRadius: SW * 0.8,
    backgroundColor: 'rgba(220, 38, 38, 0.08)',
  },
  waveMid: {
    position: 'absolute',
    top: -SW * 0.35,
    left: -SW * 0.15,
    width: SW * 1.3,
    height: SW * 1.3,
    borderRadius: SW * 0.65,
    backgroundColor: 'rgba(220, 38, 38, 0.11)',
  },
  waveSmall: {
    position: 'absolute',
    top: -SW * 0.18,
    left: SW * 0.05,
    width: SW * 0.9,
    height: SW * 0.9,
    borderRadius: SW * 0.45,
    backgroundColor: 'rgba(220, 38, 38, 0.14)',
  },
  glow: {
    position: 'absolute',
    top: 60,
    alignSelf: 'center',
    width: 220,
    height: 220,
    borderRadius: 110,
    backgroundColor: 'rgba(220, 38, 38, 0.07)',
  },
});

// ─── Estilos principais ────────────────────────────────────────────────
const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.black,
  },
  bgDark: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: COLORS.black,
  },
  logoSection: {
    alignItems: 'center',
    paddingBottom: 8,
    zIndex: 1,
  },
  logoImage: {},
  kav: {
    flex: 1,
    zIndex: 1,
  },
  scroll: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: SW <= 360 ? 16 : 20,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: SW <= 360 ? 18 : 22,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 16 },
    shadowOpacity: 0.3,
    shadowRadius: 24,
    elevation: 12,
  },
  cardTitle: {
    fontFamily: FONTS.bold,
    fontSize: SW <= 360 ? 20 : 22,
    color: COLORS.black,
    marginBottom: 4,
  },
  cardSubtitle: {
    fontFamily: FONTS.regular,
    fontSize: SW <= 360 ? 12.5 : 13.5,
    color: '#6B7280',
    marginBottom: 16,
  },
  errorBox: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 14,
  },
  errorText: {
    fontFamily: FONTS.medium,
    fontSize: 13,
    color: '#DC2626',
  },
  inputGroup: {
    marginBottom: 12,
  },
  inputLabel: {
    fontFamily: FONTS.semiBold,
    fontSize: 13,
    color: '#374151',
    marginBottom: 5,
  },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F9FAFB',
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#E5E7EB',
    height: 48,
    paddingHorizontal: 14,
    gap: 10,
  },
  inputIcon: {},
  input: {
    flex: 1,
    height: '100%',
    fontFamily: FONTS.regular,
    fontSize: 14.5,
    color: COLORS.black,
  },
  eyeBtn: {
    padding: 4,
  },
  optionsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
    marginTop: 2,
  },
  rememberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: '#D1D5DB',
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  checkboxOn: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  checkboxMark: {
    fontSize: 12,
    color: COLORS.onPrimary,
    fontFamily: FONTS.bold,
    lineHeight: 16,
  },
  rememberText: {
    fontFamily: FONTS.medium,
    fontSize: 13.5,
    color: '#374151',
  },
  forgotText: {
    fontFamily: FONTS.semiBold,
    fontSize: 13.5,
    color: COLORS.primary,
  },
  enterBtn: {
    height: 50,
    backgroundColor: COLORS.primary,
    borderRadius: 16,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 10,
    elevation: 6,
  },
  enterBtnDisabled: {
    opacity: 0.75,
  },
  enterBtnText: {
    fontFamily: FONTS.bold,
    fontSize: 16,
    color: COLORS.onPrimary,
  },
  divider: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 18,
    gap: 10,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: '#E5E7EB',
  },
  dividerText: {
    fontFamily: FONTS.medium,
    fontSize: 13,
    color: '#9CA3AF',
  },
  bioBtn: {
    height: 52,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.primaryTint,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: COLORS.primaryBorder,
  },
  bioBtnText: {
    fontFamily: FONTS.semiBold,
    fontSize: 15,
    color: COLORS.primaryDark,
  },
  secureRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
    marginTop: 18,
  },
  secureText: {
    fontFamily: FONTS.medium,
    fontSize: 12,
    color: '#10B981',
  },
});
