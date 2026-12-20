import React, {
  useState,
  useRef,
  useEffect,
  useCallback,
  useMemo,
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
  BackHandler,
  Keyboard,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { COLORS, FONTS, FONT_SCALE } from '../constants/theme';
import { useAuth } from '../contexts/AuthContext';
import { api, PendingVehicleKm } from '../services/api';
import { isTrackerTestPostponed } from '../services/trackerTestSession';
import { ConfirmDialog, ConfirmDialogType } from '../components/ConfirmDialog';
import { Car } from 'lucide-react-native';

const { width: SW, height: SH } = Dimensions.get('window');

// ─── Círculos decorativos vermelhos (igual à tela de login) ───────────
function ThemeWaves() {
  return (
    <>
      <View style={waveStyles.waveLarge} />
      <View style={waveStyles.waveMid} />
      <View style={waveStyles.waveSmall} />
      <View style={waveStyles.glow} />
    </>
  );
}

const waveStyles = StyleSheet.create({
  waveLarge: {
    position: 'absolute',
    width: SW * 1.6,
    height: SW * 1.6,
    borderRadius: SW * 0.8,
    backgroundColor: 'rgba(220,38,38,0.08)',
    top: -SW * 0.5,
    left: -SW * 0.3,
  },
  waveMid: {
    position: 'absolute',
    width: SW * 1.1,
    height: SW * 1.1,
    borderRadius: SW * 0.55,
    borderWidth: 1,
    borderColor: 'rgba(220,38,38,0.12)',
    top: -SW * 0.2,
    right: -SW * 0.2,
  },
  waveSmall: {
    position: 'absolute',
    width: SW * 0.65,
    height: SW * 0.65,
    borderRadius: SW * 0.325,
    borderWidth: 1,
    borderColor: 'rgba(220,38,38,0.14)',
    bottom: SH * 0.14,
    right: -SW * 0.1,
  },
  glow: {
    position: 'absolute',
    width: 180,
    height: 180,
    borderRadius: 90,
    backgroundColor: 'rgba(220,38,38,0.08)',
    bottom: SH * 0.08,
    left: -40,
  },
});

// ─── Indicador de etapas ("1 de 2" / "2 de 2") ────────────────────────
function StepIndicator({ current, total }: { current: number; total: number }) {
  if (total <= 1) return null;

  return (
    <View style={indStyles.wrap}>
      <View style={indStyles.circlesRow}>
        <View
          style={[
            indStyles.circle,
            current === 0 ? indStyles.circleActive : indStyles.circleDone,
          ]}
        >
          <Text
            style={[
              indStyles.circleText,
              current === 0 ? indStyles.circleTextActive : indStyles.circleTextDone,
            ]}
          >
            1
          </Text>
        </View>

        <View
          style={[
            indStyles.line,
            current > 0 ? indStyles.lineActive : indStyles.lineInactive,
          ]}
        />

        <View
          style={[
            indStyles.circle,
            current === 1 ? indStyles.circleActive : indStyles.circleInactive,
          ]}
        >
          <Text
            style={[
              indStyles.circleText,
              current === 1 ? indStyles.circleTextActive : indStyles.circleTextInactive,
            ]}
          >
            2
          </Text>
        </View>
      </View>

      <Text style={indStyles.label} maxFontSizeMultiplier={FONT_SCALE.compact}>
        {`${current + 1} de ${total}`}
      </Text>
    </View>
  );
}

const indStyles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    marginBottom: 20,
  },
  circlesRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  circle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  circleActive: {
    backgroundColor: COLORS.primary,
  },
  circleDone: {
    backgroundColor: COLORS.primary,
  },
  circleInactive: {
    backgroundColor: '#1F2937',
    borderWidth: 1.5,
    borderColor: '#4B5563',
  },
  circleText: {
    fontFamily: FONTS.bold,
    fontSize: 14,
  },
  circleTextActive: {
    color: COLORS.onPrimary,
  },
  circleTextDone: {
    color: COLORS.onPrimary,
  },
  circleTextInactive: {
    color: '#9CA3AF',
  },
  line: {
    width: 48,
    height: 2,
    marginHorizontal: 4,
  },
  lineActive: {
    backgroundColor: COLORS.primary,
  },
  lineInactive: {
    backgroundColor: '#374151',
  },
  label: {
    fontFamily: FONTS.medium,
    fontSize: 12.5,
    color: '#9CA3AF',
    marginTop: 8,
  },
});

// ─── Máscara de milhar (ex.: 45.320) ──────────────────────────────────
function formatThousandKm(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  return Number(digits).toLocaleString('pt-BR');
}

export default function OnboardingScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { token } = useAuth();

  const [loadingProfile, setLoadingProfile] = useState(true);
  const [needsNickname, setNeedsNickname] = useState(false);
  const [pendingVehicles, setPendingVehicles] = useState<PendingVehicleKm[]>([]);

  // Step 0 = nickname, step 1 = km
  const [stepIndex, setStepIndex] = useState(0);

  // Form values
  const [nickname, setNickname] = useState('');
  const [kmValues, setKmValues] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  // Error dialog
  const [confirmDialog, setConfirmDialog] = useState<{
    visible: boolean;
    type: ConfirmDialogType;
    title: string;
    description: string;
    singleButton?: boolean;
  }>({
    visible: false,
    type: 'erro',
    title: '',
    description: '',
    singleButton: true,
  });

  // Animação de entrada
  const cardAnim = useRef(new Animated.Value(40)).current;
  const cardOpacity = useRef(new Animated.Value(0)).current;

  // Bloqueia botão de voltar físico no Android
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => sub.remove();
  }, []);

  // Teclado: reduz o logo para o card (campo + botão) caber acima do teclado
  const scrollRef = useRef<ScrollView>(null);
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const showSub = Keyboard.addListener(showEvent, () => setKeyboardVisible(true));
    const hideSub = Keyboard.addListener(hideEvent, () => setKeyboardVisible(false));
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  const scrollToBottomSoon = () => {
    setTimeout(() => {
      scrollRef.current?.scrollToEnd({ animated: true });
    }, 250);
  };

  useEffect(() => {
    Animated.parallel([
      Animated.timing(cardAnim, {
        toValue: 0,
        duration: 450,
        useNativeDriver: true,
      }),
      Animated.timing(cardOpacity, {
        toValue: 1,
        duration: 450,
        useNativeDriver: true,
      }),
    ]).start();
  }, []);

  // Busca dados de perfil do onboarding
  const loadProfile = useCallback(async () => {
    if (!token) return;
    try {
      setLoadingProfile(true);
      const profile = await api.getProfile(token);

      const hasNickname = profile.needs_nickname;
      const hasVehicles =
        Array.isArray(profile.vehicles_pending_km) &&
        profile.vehicles_pending_km.length > 0;

      if (!profile.onboarding_required && !hasNickname && !hasVehicles) {
        router.replace('/(tabs)/vehicles');
        return;
      }

      setNeedsNickname(hasNickname);
      setPendingVehicles(profile.vehicles_pending_km ?? []);
      if (profile.nickname) setNickname(profile.nickname);
    } catch {
      // Se falhar ao consultar, não trava a tela
    } finally {
      setLoadingProfile(false);
    }
  }, [token, router]);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  // Define steps
  const steps: Array<'nickname' | 'km'> = useMemo(() => {
    const s: Array<'nickname' | 'km'> = [];
    if (needsNickname) s.push('nickname');
    if (pendingVehicles.length > 0) s.push('km');
    return s;
  }, [needsNickname, pendingVehicles.length]);

  const currentStep = steps[stepIndex] ?? 'km';
  const totalSteps = steps.length;
  const isLastStep = stepIndex >= totalSteps - 1;

  // Validação Etapa 1 (2 a 30 caracteres)
  const isNicknameValid =
    nickname.trim().length >= 2 && nickname.trim().length <= 30;

  // Validação Etapa 2 (todos os veículos devem ter km preenchido)
  const isKmValid = useMemo(() => {
    if (pendingVehicles.length === 0) return true;
    return pendingVehicles.every((v) => {
      const val = kmValues[String(v.vehicle_id)] ?? '';
      return val.replace(/\D/g, '').length > 0;
    });
  }, [pendingVehicles, kmValues]);

  // Transição suave entre etapas
  const handleNextStep = () => {
    Keyboard.dismiss();
    cardOpacity.setValue(0);
    cardAnim.setValue(30);
    setStepIndex((prev) => prev + 1);
    Animated.parallel([
      Animated.timing(cardAnim, {
        toValue: 0,
        duration: 300,
        useNativeDriver: true,
      }),
      Animated.timing(cardOpacity, {
        toValue: 1,
        duration: 300,
        useNativeDriver: true,
      }),
    ]).start();
  };

  // Envio final com PUT /api/mobile/profile
  const handleSubmit = async () => {
    if (!token) return;
    Keyboard.dismiss();
    setSubmitting(true);

    try {
      const payload: {
        nickname?: string;
        odometers?: { vehicle_id: string | number; km: string }[];
      } = {};

      if (needsNickname && nickname.trim()) {
        payload.nickname = nickname.trim();
      }

      if (pendingVehicles.length > 0) {
        payload.odometers = pendingVehicles.map((v) => ({
          vehicle_id: v.vehicle_id,
          km: kmValues[String(v.vehicle_id)] ?? '0',
        }));
      }

      const res = await api.updateProfile(token, payload);

      if (!res.onboarding_required) {
        if (res.pending_unblock) {
          router.replace(
            `/tracker-test?vehicleId=${encodeURIComponent(res.pending_unblock.vehicle_id)}&resumeUnblock=1`
          );
        } else if (
          (res.tracker_tests_pending ?? []).some(
            (v) => !isTrackerTestPostponed(v.vehicle_id)
          )
        ) {
          router.replace('/tracker-test');
        } else {
          router.replace('/(tabs)/vehicles');
        }
      } else {
        // Se ainda restar pendência, recarrega
        await loadProfile();
      }
    } catch (err: any) {
      setConfirmDialog({
        visible: true,
        type: 'erro',
        title: 'Não foi possível salvar',
        description: err.message || 'Verifique os dados e tente novamente.',
        singleButton: true,
      });
    } finally {
      setSubmitting(false);
    }
  };

  if (loadingProfile) {
    return (
      <View style={styles.loadingRoot}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <View style={styles.bgDark} />
      <ThemeWaves />

      <KeyboardAvoidingView
        style={styles.kav}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
      <ScrollView
        ref={scrollRef}
        style={styles.kav}
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingTop: Math.max(insets.top, 24) + (keyboardVisible ? 4 : 16),
            paddingBottom: keyboardVisible ? 16 : Math.max(insets.bottom, 24) + 16,
          },
        ]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}
      >
        {/* ─── Logo oficial Lira Tracker no topo (reduz com teclado aberto) ─── */}
        <View style={[styles.logoWrap, keyboardVisible && styles.logoWrapSmall]}>
          <Image
            source={require('../assets/logo-lira-tracker.png')}
            style={keyboardVisible ? styles.logoImageSmall : styles.logoImage}
            resizeMode="contain"
          />
        </View>

        {/* ─── Indicador de etapas ("1 de 2" / "2 de 2") ─── */}
        <StepIndicator current={stepIndex} total={totalSteps} />

        {/* ─── Card Branco Arredondado ─── */}
          <Animated.View
            style={[
              styles.card,
              { transform: [{ translateY: cardAnim }], opacity: cardOpacity },
            ]}
          >
            {/* ETAPA 1: Apelido / Nome */}
            {currentStep === 'nickname' && (
              <View>
                <Text style={styles.cardTitle} maxFontSizeMultiplier={FONT_SCALE.normal}>
                  Como você gostaria de ser chamado?
                </Text>
                <Text style={styles.cardSubtitle} maxFontSizeMultiplier={FONT_SCALE.normal}>
                  Vamos personalizar sua experiência no app.
                </Text>

                <Text style={styles.inputLabel} maxFontSizeMultiplier={FONT_SCALE.normal}>
                  Seu nome ou apelido
                </Text>
                <TextInput
                  style={styles.textInput}
                  placeholder="Ex: João"
                  placeholderTextColor="#9CA3AF"
                  value={nickname}
                  onChangeText={setNickname}
                  maxLength={30}
                  maxFontSizeMultiplier={FONT_SCALE.normal}
                  autoCapitalize="words"
                  returnKeyType="done"
                  onFocus={scrollToBottomSoon}
                  onSubmitEditing={() => {
                    if (!isNicknameValid || submitting) return;
                    if (isLastStep) handleSubmit();
                    else handleNextStep();
                  }}
                />
                <Text style={styles.inputHint} maxFontSizeMultiplier={FONT_SCALE.compact}>
                  {nickname.trim().length}/30 caracteres (mínimo 2)
                </Text>

                <TouchableOpacity
                  style={[
                    styles.primaryBtn,
                    (!isNicknameValid || submitting) && styles.primaryBtnDisabled,
                  ]}
                  activeOpacity={0.85}
                  disabled={!isNicknameValid || submitting}
                  onPress={isLastStep ? handleSubmit : handleNextStep}
                >
                  {submitting ? (
                    <ActivityIndicator size="small" color={COLORS.onPrimary} />
                  ) : (
                    <Text style={styles.primaryBtnText} maxFontSizeMultiplier={FONT_SCALE.compact}>
                      {isLastStep ? 'Concluir' : 'Continuar'}
                    </Text>
                  )}
                </TouchableOpacity>
              </View>
            )}

            {/* ETAPA 2: Quilometragem dos veículos */}
            {currentStep === 'km' && (
              <View>
                <Text style={styles.cardTitle} maxFontSizeMultiplier={FONT_SCALE.normal}>
                  Qual a quilometragem atual?
                </Text>
                <Text style={styles.cardSubtitle} maxFontSizeMultiplier={FONT_SCALE.normal}>
                  Usamos para avisar a hora certa das manutenções.
                </Text>

                <View style={styles.vehiclesList}>
                  {pendingVehicles.map((v) => {
                    const key = String(v.vehicle_id);
                    const currentVal = kmValues[key] ?? '';
                    return (
                      <View key={key} style={styles.vehicleCard}>
                        {/* Imagem do veículo */}
                        <View style={styles.vehicleImgBox}>
                          {v.image_url ? (
                            <Image
                              source={{ uri: v.image_url }}
                              style={styles.vehicleImg}
                              resizeMode="contain"
                            />
                          ) : (
                            <Car size={32} color="#9CA3AF" />
                          )}
                        </View>

                        {/* Placa + Modelo */}
                        <View style={styles.vehicleInfo}>
                          <Text style={styles.vehiclePlate}>{v.plate}</Text>
                          <Text style={styles.vehicleModel} numberOfLines={1}>
                            {v.model}
                          </Text>
                        </View>

                        {/* Campo com máscara e sufixo "km" */}
                        <View style={styles.kmInputContainer}>
                          <TextInput
                            style={styles.kmTextInput}
                            placeholder="0"
                            placeholderTextColor="#9CA3AF"
                            keyboardType="numeric"
                            returnKeyType="done"
                            onFocus={() => {
                              if (pendingVehicles.length <= 2) scrollToBottomSoon();
                            }}
                            value={currentVal}
                            onChangeText={(t) => {
                              const masked = formatThousandKm(t);
                              setKmValues((prev) => ({
                                ...prev,
                                [key]: masked,
                              }));
                            }}
                          />
                          <Text style={styles.kmSuffix}>km</Text>
                        </View>
                      </View>
                    );
                  })}
                </View>

                <TouchableOpacity
                  style={[
                    styles.primaryBtn,
                    (!isKmValid || submitting) && styles.primaryBtnDisabled,
                  ]}
                  activeOpacity={0.85}
                  disabled={!isKmValid || submitting}
                  onPress={handleSubmit}
                >
                  {submitting ? (
                    <ActivityIndicator size="small" color={COLORS.onPrimary} />
                  ) : (
                    <Text style={styles.primaryBtnText}>Concluir</Text>
                  )}
                </TouchableOpacity>
              </View>
            )}
          </Animated.View>
      </ScrollView>
      </KeyboardAvoidingView>

      {/* Aviso de erro no estilo do app (ConfirmDialog) */}
      <ConfirmDialog
        visible={confirmDialog.visible}
        type={confirmDialog.type}
        title={confirmDialog.title}
        description={confirmDialog.description}
        singleButton={confirmDialog.singleButton}
        confirmText="OK"
        onCancel={() =>
          setConfirmDialog((prev) => ({ ...prev, visible: false }))
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#0B0B0B',
  },
  loadingRoot: {
    flex: 1,
    backgroundColor: '#0B0B0B',
    justifyContent: 'center',
    alignItems: 'center',
  },
  bgDark: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#0B0B0B',
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  logoWrap: {
    alignItems: 'center',
    marginBottom: 20,
  },
  logoWrapSmall: {
    marginBottom: 8,
  },
  logoImage: {
    width: 240,
    height: 72,
  },
  logoImageSmall: {
    width: 140,
    height: 40,
  },
  kav: {
    flex: 1,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 28,
    padding: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.15,
    shadowRadius: 24,
    elevation: 8,
  },
  cardTitle: {
    fontFamily: FONTS.bold,
    fontSize: 24,
    color: '#111827',
    marginBottom: 8,
    lineHeight: 32,
  },
  cardSubtitle: {
    fontFamily: FONTS.regular,
    fontSize: 14,
    color: '#6B7280',
    marginBottom: 22,
    lineHeight: 20,
  },
  inputLabel: {
    fontFamily: FONTS.medium,
    fontSize: 13,
    color: '#374151',
    marginBottom: 6,
  },
  textInput: {
    height: 52,
    backgroundColor: '#F9FAFB',
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#E5E7EB',
    paddingHorizontal: 16,
    fontFamily: FONTS.medium,
    fontSize: 16,
    color: '#111827',
  },
  inputHint: {
    fontFamily: FONTS.regular,
    fontSize: 11.5,
    color: '#9CA3AF',
    textAlign: 'right',
    marginTop: 4,
    marginBottom: 24,
  },
  vehiclesList: {
    gap: 12,
    marginBottom: 24,
  },
  vehicleCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#F3F4F6',
    padding: 12,
    gap: 12,
  },
  vehicleImgBox: {
    width: 68,
    height: 48,
    borderRadius: 10,
    backgroundColor: '#F9FAFB',
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
  },
  vehicleImg: {
    width: '100%',
    height: '100%',
  },
  vehicleInfo: {
    flex: 1,
  },
  vehiclePlate: {
    fontFamily: FONTS.bold,
    fontSize: 15,
    color: '#111827',
  },
  vehicleModel: {
    fontFamily: FONTS.regular,
    fontSize: 12.5,
    color: '#6B7280',
    marginTop: 2,
  },
  kmInputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#E5E7EB',
    paddingHorizontal: 12,
    height: 46,
    minWidth: 115,
  },
  kmTextInput: {
    flex: 1,
    fontFamily: FONTS.bold,
    fontSize: 15,
    color: '#111827',
    textAlign: 'right',
  },
  kmSuffix: {
    fontFamily: FONTS.regular,
    fontSize: 13,
    color: '#6B7280',
    marginLeft: 4,
  },
  primaryBtn: {
    height: 56,
    backgroundColor: COLORS.primary,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 10,
    elevation: 4,
  },
  primaryBtnDisabled: {
    opacity: 0.45,
    shadowOpacity: 0,
    elevation: 0,
  },
  primaryBtnText: {
    fontFamily: FONTS.bold,
    fontSize: 16,
    color: COLORS.onPrimary,
  },
});
