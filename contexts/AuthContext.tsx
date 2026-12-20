import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
} from 'react';
import { Platform, AppState } from 'react-native';
import { Session, User } from '@supabase/supabase-js';
import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';
import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../lib/supabase';
import { api, setOnUnauthorizedCallback, NotificationPrefs, UserProfile, CompanyBrand } from '../services/api';

// ─── Chaves de armazenamento ───────────────────────────────────────────
export const KEYS = {
  BIOMETRICS_ENABLED:  '@lira_bio_enabled',
  BIOMETRICS_PROMPTED: '@lira_bio_prompted',
  BIO_EMAIL:           'lira_bio_email',
  BIO_PASSWORD:        'lira_bio_password',
  REFRESH_TOKEN:       'lira_refresh_token',
  SAVED_EMAIL:         '@lira_saved_email',
  REMEMBER_ME:         '@lira_remember_me',
  FCM_TOKEN:           '@lira_fcm_token',
  NOTIF_PREFS:         '@lira_notification_prefs',
};

// Configura o comportamento das notificações com o app em primeiro plano
// Lê data.pref e, se a opção estiver desligada nas preferências salvas, não exibe a notificação.
Notifications.setNotificationHandler({
  handleNotification: async (notification) => {
    try {
      const data = notification?.request?.content?.data as Record<string, any> | undefined;
      const prefKey = data?.pref;

      if (prefKey) {
        const savedPrefsStr = await AsyncStorage.getItem(KEYS.NOTIF_PREFS);
        if (savedPrefsStr) {
          const prefs: NotificationPrefs = JSON.parse(savedPrefsStr);
          let isAllowed = true;

          switch (prefKey) {
            case 'ignition_on':
              isAllowed = prefs.ignition_on !== false;
              break;
            case 'ignition_off':
              isAllowed = prefs.ignition_off !== false;
              break;
            case 'speed':
            case 'overspeed':
              isAllowed = prefs.speed !== false;
              break;
            case 'power':
            case 'power_cut':
              isAllowed = prefs.power !== false;
              break;
            case 'maintenance':
              isAllowed = prefs.maintenance !== false;
              break;
            case 'anchor':
              isAllowed = prefs.anchor !== false;
              break;
            case 'risk':
              isAllowed = prefs.risk !== false;
              break;
            case 'geofence':
              isAllowed = prefs.geofence !== false;
              break;
            case 'low_battery':
              isAllowed = prefs.low_battery !== false;
              break;
            default:
              isAllowed = true;
          }

          if (!isAllowed) {
            return {
              shouldShowAlert: false,
              shouldPlaySound: false,
              shouldSetBadge: false,
            };
          }
        }
      }
    } catch (e) {
      console.warn('[NotificationHandler] Erro ao verificar data.pref:', e);
    }

    return {
      shouldShowAlert: true,
      shouldPlaySound: true,
      shouldSetBadge: true,
    };
  },
});

// ─── Tipos ─────────────────────────────────────────────────────────────
export interface BiometricAuthResult {
  ok: boolean;
  cancelled?: boolean;
  invalidCredentials?: boolean;
  notConfigured?: boolean;
}

export interface EnableBiometricResult {
  success: boolean;
  cancelled?: boolean;
  needsPassword?: boolean;
}

interface AuthContextType {
  user: User | null;
  session: Session | null;
  token: string | null;
  isLoading: boolean;
  biometricsAvailable: boolean;
  biometricsEnabled: boolean;
  showBiometricPromptModal: boolean;
  setShowBiometricPromptModal: (v: boolean) => void;
  hasActiveRentals: boolean;
  setHasActiveRentals: (v: boolean) => void;
  rentalsEnabled: boolean;
  brand: CompanyBrand | null;
  mapProvider: 'mapbox' | 'google';
  canBlockVehicles: boolean;
  profile: UserProfile | null;
  refreshProfile: (token?: string) => Promise<UserProfile | undefined>;

  signIn: (email: string, password: string, rememberMe?: boolean) => Promise<void>;
  signOut: () => Promise<void>;
  forgotPassword: (email: string) => Promise<void>;

  /** Tenta login via biometria automática na abertura do app */
  tryAutoLogin: () => Promise<BiometricAuthResult>;
  /** Login biométrico iniciado manualmente pelo usuário */
  signInWithBiometrics: () => Promise<BiometricAuthResult>;

  enableBiometrics: (email?: string, password?: string) => Promise<EnableBiometricResult>;
  disableBiometrics: () => Promise<void>;
  dismissBiometricsPrompt: () => Promise<void>;
  /** Chamado pela tela principal (tabs) para liberar pop-ups adiados */
  markMainScreenReady: () => void;
}

const AuthContext = createContext<AuthContextType>({} as AuthContextType);

let pushRegInFlight: Promise<void> | null = null;
let lastPushRegAt = 0;

// Pop-ups nativos (permissão de notificação) e o modal de biometria só podem
// aparecer depois que o usuário chega à tela principal (tabs). Em cima do
// onboarding / teste do rastreador eles disputam foco com o teclado e, no iOS,
// deixavam a tela sem responder ao toque.
let promptsAllowed = false;
let pendingPushAccessToken: string | null = null;

// Helper para configurar o canal alerts e registrar FCM token na API
export async function registerPushTokenSafely(accessToken: string) {
  if (Platform.OS === 'web' || !accessToken) return;
  if (pushRegInFlight) return pushRegInFlight;
  if (Date.now() - lastPushRegAt < 15_000) return;

  pushRegInFlight = (async () => {
  try {

    // Cria o canal de notificações "alerts" (id: alerts, nome: "Alertas do veículo", importância ALTA e som)
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('alerts', {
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

    // Permissão no Android 13+ (POST_NOTIFICATIONS)
    const existing = await Notifications.getPermissionsAsync();
    let finalStatus = existing.status;
    if (finalStatus !== 'granted') {
      if (!promptsAllowed) {
        // Ainda fora da tela principal: adia o pedido de permissão
        pendingPushAccessToken = accessToken;
        return;
      }
      const requested = await Notifications.requestPermissionsAsync();
      finalStatus = requested.status;
    }
    if (finalStatus !== 'granted') return;

    // Obtém o token FCM nativo do dispositivo
    let fcmToken: string | undefined;
    try {
      const deviceToken = await Notifications.getDevicePushTokenAsync();
      fcmToken = deviceToken.data;
    } catch (e1) {
      console.warn('[PushToken] Falha ao obter DevicePushToken:', e1);
    }

    // Fallback caso getDevicePushTokenAsync não esteja disponível
    if (!fcmToken) {
      try {
        const projectId =
          Constants?.expoConfig?.extra?.eas?.projectId ??
          Constants?.easConfig?.projectId ??
          '71baf804-fac8-4ba3-a323-79b1837789ec';
        const expoToken = await Notifications.getExpoPushTokenAsync({ projectId });
        fcmToken = expoToken.data;
      } catch (e2) {
        console.warn('[PushToken] Falha ao obter ExpoPushToken:', e2);
      }
    }

    if (fcmToken && accessToken) {
      await AsyncStorage.setItem(KEYS.FCM_TOKEN, fcmToken);

      // Metadados do aparelho requeridos pela API
      const device_model =
        Device.modelName ||
        Device.deviceName ||
        Device.designName ||
        (Platform.OS === 'android' ? 'Dispositivo Android' : 'Dispositivo iOS');
      const os_version = Device.osVersion || String(Platform.Version);
      const app_version = Constants.expoConfig?.version ?? Constants.nativeAppVersion ?? '1.0.0';
      const platform = Platform.OS === 'ios' ? 'ios' : 'android';

      await api.registerPushToken(accessToken, fcmToken, {
        platform,
        device_model,
        os_version,
        app_version,
      });
    }
    lastPushRegAt = Date.now();
  } catch (e) {
    console.warn('[PushToken] Erro ao registrar:', e);
  } finally {
    pushRegInFlight = null;
  }
  })();

  return pushRegInFlight;
}

// ─── Provider ──────────────────────────────────────────────────────────
export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [session, setSession]       = useState<Session | null>(null);
  const [user, setUser]             = useState<User | null>(null);
  const [isLoading, setIsLoading]   = useState(true);
  const [bioAvailable, setBioAvail] = useState(false);
  const [bioEnabled, setBioEnabled] = useState(false);
  const [showModal, setShowModal]   = useState(false);
  const [hasActiveRentals, setHasActiveRentals] = useState(false);
  const [rentalsEnabled, setRentalsEnabled] = useState(false);
  const [brand, setBrand] = useState<CompanyBrand | null>(null);
  const [mapProvider, setMapProvider] = useState<'mapbox' | 'google'>('mapbox');
  const [canBlockVehicles, setCanBlockVehicles] = useState(true);
  const [profile, setProfile] = useState<UserProfile | null>(null);

  const sessionRef = React.useRef<Session | null>(null);
  sessionRef.current = session;

  const refreshProfile = useCallback(async (authToken?: string): Promise<UserProfile | undefined> => {
    const t = authToken || sessionRef.current?.access_token;
    if (!t) return undefined;
    try {
      const p = await api.getProfile(t);
      setProfile(p);
      setHasActiveRentals(Boolean(p.has_active_rentals));
      setRentalsEnabled(Boolean(p.rentals_enabled ?? p.has_active_rentals));
      setBrand(p.brand ?? null);
      setMapProvider(p.map_provider === 'google' ? 'google' : 'mapbox');
      setCanBlockVehicles(p.can_block_vehicles !== false);
      return p;
    } catch (e) {
      // Erro temporário de rede não deve esconder menus nem deslogar
      console.warn('[AuthContext] refreshProfile error:', e);
      return undefined;
    }
  }, []);

  // Credenciais mantidas em memória para ativação imediata de biometria pós-login
  const pendingCredentialsRef = React.useRef<{ email: string; password: string } | null>(null);
  const bioPromptPendingRef = React.useRef(false);

  // Chamado pela tela principal (tabs) ao montar: libera os pop-ups adiados,
  // um de cada vez (primeiro notificação, depois biometria).
  const markMainScreenReady = useCallback(() => {
    if (promptsAllowed) return;
    promptsAllowed = true;
    const tokenToRegister = pendingPushAccessToken ?? sessionRef.current?.access_token ?? null;
    pendingPushAccessToken = null;

    setTimeout(async () => {
      if (tokenToRegister) {
        try {
          await Promise.race([
            registerPushTokenSafely(tokenToRegister),
            new Promise((r) => setTimeout(r, 6000)),
          ]);
        } catch {}
      }
      if (bioPromptPendingRef.current && sessionRef.current) {
        bioPromptPendingRef.current = false;
        setTimeout(() => {
          if (sessionRef.current) setShowModal(true);
        }, 400);
      }
    }, 900);
  }, []);

  // ── Inicialização ──────────────────────────────────────────────────
  useEffect(() => {
    let mounted = true;

    // Callback para deslogar e limpar sessão local se qualquer chamada à API responder 401
    setOnUnauthorizedCallback(async () => {
      try {
        await AsyncStorage.multiRemove([KEYS.FCM_TOKEN, KEYS.NOTIF_PREFS]);
      } catch {}
      promptsAllowed = false;
      pendingPushAccessToken = null;
      setProfile(null);
      setBrand(null);
      setRentalsEnabled(false);
      setHasActiveRentals(false);
      setCanBlockVehicles(true);
      setSession(null);
      setUser(null);
    });

    async function init() {
      try {
        const hasHW    = await LocalAuthentication.hasHardwareAsync();
        const enrolled = await LocalAuthentication.isEnrolledAsync();
        const avail    = hasHW && enrolled;
        if (mounted) setBioAvail(avail);

        const pref = await AsyncStorage.getItem(KEYS.BIOMETRICS_ENABLED);
        if (mounted) setBioEnabled(pref === 'true');

        const { data, error } = await supabase.auth.getSession();
        if (!error && data.session && mounted) {
          setSession(data.session);
          setUser(data.session.user);
          sessionRef.current = data.session;
          const t = data.session.access_token;
          setTimeout(() => registerPushTokenSafely(t), 900);
          refreshProfile(data.session.access_token);
          api.getNotificationPrefs(data.session.access_token).then((prefs) => {
            AsyncStorage.setItem(KEYS.NOTIF_PREFS, JSON.stringify(prefs)).catch(() => {});
          }).catch(() => {});
        }
      } catch (e) {
        console.warn('[AuthContext] init error:', e);
      } finally {
        if (mounted) setIsLoading(false);
      }
    }

    init();

    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (_event, s) => {
        if (!mounted) return;
        setSession(s);
        setUser(s?.user ?? null);
        sessionRef.current = s;
        setIsLoading(false);
        if (s?.access_token) {
          const t = s.access_token;
          setTimeout(() => registerPushTokenSafely(t), 900);
          api.getNotificationPrefs(s.access_token).then((prefs) => {
            AsyncStorage.setItem(KEYS.NOTIF_PREFS, JSON.stringify(prefs)).catch(() => {});
          }).catch(() => {});
        }
      }
    );

    // Escuta atualizações de token (onNewToken) do FCM
    const tokenSub = Notifications.addPushTokenListener(async (tokenData) => {
      try {
        const newToken = tokenData?.data;
        if (!newToken) return;
        await AsyncStorage.setItem(KEYS.FCM_TOKEN, newToken);
        const curToken = sessionRef.current?.access_token;
        if (curToken) {
          const device_model =
            Device.modelName ||
            Device.deviceName ||
            Device.designName ||
            (Platform.OS === 'android' ? 'Dispositivo Android' : 'Dispositivo iOS');
          const os_version = Device.osVersion || String(Platform.Version);
          const app_version = Constants.expoConfig?.version ?? Constants.nativeAppVersion ?? '1.0.0';
          const platform = Platform.OS === 'ios' ? 'ios' : 'android';

          await api.registerPushToken(curToken, newToken, {
            platform,
            device_model,
            os_version,
            app_version,
          });
        }
      } catch (e) {
        console.warn('[PushToken] Erro no addPushTokenListener:', e);
      }
    });

    // Reenvia o push token com metadados do aparelho e sincroniza preferências a cada abertura / retorno ao app
    const appStateSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        const curToken = sessionRef.current?.access_token;
        if (curToken) {
          registerPushTokenSafely(curToken);
          api.getNotificationPrefs(curToken).then((prefs) => {
            AsyncStorage.setItem(KEYS.NOTIF_PREFS, JSON.stringify(prefs)).catch(() => {});
          }).catch(() => {});
        }
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
      tokenSub.remove();
      appStateSub.remove();
    };
  }, []);

  const signIn = useCallback(
    async (email: string, password: string, rememberMe = true) => {
      const cleanEmail = email.trim();
      const { data, error } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password,
      });

      if (error) throw error;

      if (data.session) {
        setSession(data.session);
        setUser(data.session.user);
        pendingCredentialsRef.current = { email: cleanEmail, password };

        setTimeout(() => registerPushTokenSafely(data.session.access_token), 900);
        refreshProfile(data.session.access_token);

        if (rememberMe) {
          await AsyncStorage.setItem(KEYS.SAVED_EMAIL, cleanEmail);
          await AsyncStorage.setItem(KEYS.REMEMBER_ME, 'true');
        } else {
          await AsyncStorage.multiRemove([KEYS.SAVED_EMAIL, KEYS.REMEMBER_ME]);
        }

        const prompted = await AsyncStorage.getItem(KEYS.BIOMETRICS_PROMPTED);
        const enabled  = await AsyncStorage.getItem(KEYS.BIOMETRICS_ENABLED);

        if (enabled === 'true') {
          // Mantém as credenciais sincronizadas no cofre seguro caso o usuário tenha alterado a senha
          try {
            await SecureStore.setItemAsync(KEYS.BIO_EMAIL, cleanEmail, {
              keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK,
            });
            await SecureStore.setItemAsync(KEYS.BIO_PASSWORD, password, {
              keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK,
            });
          } catch (e) {
            console.warn('[AuthContext] Falha ao sincronizar cofre no login:', e);
          }
        } else if (bioAvailable && !prompted) {
          // Só será exibido quando o usuário chegar à tela principal
          bioPromptPendingRef.current = true;
        }
      }
    },
    [bioAvailable]
  );

  const forgotPassword = useCallback(async (email: string) => {
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: 'liratracker://reset-password',
    });
    if (error) throw error;
  }, []);

  const signOut = useCallback(async () => {
    try {
      const fcmToken = await AsyncStorage.getItem(KEYS.FCM_TOKEN);
      const curToken = sessionRef.current?.access_token;
      if (fcmToken && curToken) {
        try {
          await api.removePushToken(curToken, fcmToken, 'android');
        } catch (e) {
          console.warn('[PushToken] Erro ao remover token na API no signOut:', e);
        }
      }
      await AsyncStorage.multiRemove([KEYS.FCM_TOKEN, KEYS.NOTIF_PREFS]);
      // Apaga apenas a sessão local do aparelho sem apagar os dados da biometria
      await supabase.auth.signOut({ scope: 'local' });
    } catch (e) {
      console.warn('[AuthContext] Erro ao efetuar signOut:', e);
    }
    promptsAllowed = false;
    pendingPushAccessToken = null;
    bioPromptPendingRef.current = false;
    setShowModal(false);
    setProfile(null);
    setBrand(null);
    setRentalsEnabled(false);
    setHasActiveRentals(false);
    setCanBlockVehicles(true);
    setSession(null);
    setUser(null);
  }, []);

  const enableBiometrics = useCallback(
    async (emailParam?: string, passwordParam?: string): Promise<EnableBiometricResult> => {
      try {
        const emailToSave = emailParam?.trim() || pendingCredentialsRef.current?.email;
        const passToSave = passwordParam || pendingCredentialsRef.current?.password;

        if (!emailToSave || !passToSave) {
          return { success: false, needsPassword: true };
        }

        const result = await LocalAuthentication.authenticateAsync({
          promptMessage: 'Confirme sua biometria para ativar',
          cancelLabel: 'Cancelar',
          fallbackLabel: 'Usar Senha',
          disableDeviceFallback: false,
        });

        if (!result.success) {
          return { success: false, cancelled: true };
        }

        // Salva e-mail e senha no cofre seguro do celular (Keystore / Keychain)
        await SecureStore.setItemAsync(KEYS.BIO_EMAIL, emailToSave, {
          keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK,
        });
        await SecureStore.setItemAsync(KEYS.BIO_PASSWORD, passToSave, {
          keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK,
        });

        await AsyncStorage.setItem(KEYS.BIOMETRICS_ENABLED, 'true');
        await AsyncStorage.setItem(KEYS.BIOMETRICS_PROMPTED, 'true');
        setBioEnabled(true);
        setShowModal(false);
        return { success: true };
      } catch (e) {
        console.warn('[AuthContext] enableBiometrics error:', e);
        return { success: false };
      }
    },
    []
  );

  const disableBiometrics = useCallback(async () => {
    try {
      await SecureStore.deleteItemAsync(KEYS.BIO_EMAIL);
      await SecureStore.deleteItemAsync(KEYS.BIO_PASSWORD);
      await SecureStore.deleteItemAsync(KEYS.REFRESH_TOKEN);
    } catch (e) {
      console.warn('[AuthContext] disableBiometrics error:', e);
    }
    await AsyncStorage.setItem(KEYS.BIOMETRICS_ENABLED, 'false');
    setBioEnabled(false);
  }, []);

  const dismissBiometricsPrompt = useCallback(async () => {
    pendingCredentialsRef.current = null;
    await AsyncStorage.setItem(KEYS.BIOMETRICS_PROMPTED, 'true');
    setShowModal(false);
  }, []);

  const signInWithBiometrics = useCallback(async (): Promise<BiometricAuthResult> => {
    try {
      const enabled = await AsyncStorage.getItem(KEYS.BIOMETRICS_ENABLED);
      if (enabled !== 'true') return { ok: false, notConfigured: true };

      const email = await SecureStore.getItemAsync(KEYS.BIO_EMAIL);
      const password = await SecureStore.getItemAsync(KEYS.BIO_PASSWORD);

      if (!email || !password) {
        // Fallback para sessão/token legado caso ainda não tenha salvo e-mail/senha
        const legacyRefresh = await SecureStore.getItemAsync(KEYS.REFRESH_TOKEN);
        if (legacyRefresh) {
          const authRes = await LocalAuthentication.authenticateAsync({
            promptMessage: 'Entrar no Lira Tracker',
            cancelLabel: 'Cancelar',
            fallbackLabel: 'Usar Senha',
            disableDeviceFallback: false,
          });
          if (!authRes.success) return { ok: false, cancelled: true };

          const { data, error } = await supabase.auth.refreshSession({
            refresh_token: legacyRefresh,
          });
          if (!error && data.session) {
            setSession(data.session);
            setUser(data.session.user);
            registerPushTokenSafely(data.session.access_token);
            return { ok: true };
          }
        }
        return { ok: false, notConfigured: true };
      }

      // Confirmação biométrica do usuário
      const authResult = await LocalAuthentication.authenticateAsync({
        promptMessage: 'Entrar no Lira Tracker',
        cancelLabel: 'Cancelar',
        fallbackLabel: 'Usar Senha',
        disableDeviceFallback: false,
      });

      if (!authResult.success) {
        return { ok: false, cancelled: true };
      }

      // Login normal via signInWithPassword com credenciais lidas do cofre
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (error) {
        const rawMsg = error.message || '';
        // Se a senha estiver errada (trocada), apaga dados do cofre e desativa biometria
        if (rawMsg.toLowerCase().includes('invalid login credentials') || rawMsg.toLowerCase().includes('invalid credentials')) {
          await disableBiometrics();
          return { ok: false, invalidCredentials: true };
        }
        return { ok: false };
      }

      if (data.session) {
        setSession(data.session);
        setUser(data.session.user);
        pendingCredentialsRef.current = { email: email.trim(), password };
        setTimeout(() => registerPushTokenSafely(data.session.access_token), 900);
        refreshProfile(data.session.access_token);
        return { ok: true };
      }

      return { ok: false };
    } catch (e) {
      console.warn('[AuthContext] signInWithBiometrics error:', e);
      return { ok: false };
    }
  }, [disableBiometrics, refreshProfile]);

  const tryAutoLogin = useCallback(async (): Promise<BiometricAuthResult> => {
    return signInWithBiometrics();
  }, [signInWithBiometrics]);

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        token: session?.access_token ?? null,
        isLoading,
        biometricsAvailable: bioAvailable,
        biometricsEnabled: bioEnabled,
        showBiometricPromptModal: showModal,
        setShowBiometricPromptModal: setShowModal,
        hasActiveRentals,
        setHasActiveRentals,
        rentalsEnabled,
        brand,
        mapProvider,
        canBlockVehicles,
        profile,
        refreshProfile,
        signIn,
        signOut,
        forgotPassword,
        tryAutoLogin,
        signInWithBiometrics,
        enableBiometrics,
        disableBiometrics,
        dismissBiometricsPrompt,
        markMainScreenReady,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
