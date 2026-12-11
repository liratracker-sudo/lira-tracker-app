import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Switch,
  ActivityIndicator,
} from 'react-native';
import { ConfirmDialog, ConfirmDialogType } from '../../components/ConfirmDialog';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  Key,
  Gauge,
  Zap,
  Wrench,
  Anchor,
  AlertTriangle,
  Fingerprint,
  LogOut,
  Bell,
  Check,
  Send,
  BatteryMedium,
} from 'lucide-react-native';
import { COLORS, FONTS, SIZES } from '../../constants/theme';
import { useAuth, KEYS } from '../../contexts/AuthContext';
import { api, NotificationPrefs } from '../../services/api';

export default function SettingsScreen() {
  const insets = useSafeAreaInsets();
  const {
    user,
    token,
    signOut,
    biometricsAvailable,
    biometricsEnabled,
    enableBiometrics,
    disableBiometrics,
  } = useAuth();

  const [signingOut, setSigningOut] = useState(false);
  const [loadingPrefs, setLoadingPrefs] = useState(true);
  const [testingPush, setTestingPush] = useState(false);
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
    type: 'sair',
    title: '',
    description: '',
  });

  // Estado das notificações vinculadas a GET/PUT /notification-prefs
  // Nunca inicializa tudo ligado por padrão
  const [prefs, setPrefs] = useState<NotificationPrefs | null>(null);

  // Busca preferências da API e sincroniza cache local
  const fetchPrefs = useCallback(async () => {
    if (!token) return;
    try {
      setLoadingPrefs(true);
      const data = await api.getNotificationPrefs(token);
      setPrefs(data);
      await AsyncStorage.setItem(KEYS.NOTIF_PREFS, JSON.stringify(data));
    } catch {
      // Se a rota falhar, tenta usar o cache local
      const cached = await AsyncStorage.getItem(KEYS.NOTIF_PREFS);
      if (cached) {
        try {
          setPrefs(JSON.parse(cached));
        } catch {}
      } else {
        // Nunca mostra tudo ligado por padrão
        setPrefs((prev) => prev ?? {
          ignition_on: false,
          ignition_off: false,
          speed: false,
          power: false,
          maintenance: false,
          anchor: false,
          risk: false,
        });
      }
    } finally {
      setLoadingPrefs(false);
    }
  }, [token]);

  useEffect(() => {
    // Carrega do cache salvo imediatamente para renderização rápida
    AsyncStorage.getItem(KEYS.NOTIF_PREFS).then((cached) => {
      if (cached) {
        try {
          const parsed = JSON.parse(cached);
          setPrefs((cur) => cur ?? parsed);
        } catch {}
      }
    });
    fetchPrefs();
  }, [fetchPrefs]);

  // Ao mudar um botão, envia PUT só com aquele campo, ex: {"speed": false}
  // Usa a resposta para atualizar a tela; se der erro, volta o botão e avisa "Não foi possível salvar"
  const togglePref = async (key: keyof NotificationPrefs) => {
    if (!token) return;
    const basePrefs = prefs ?? {
      ignition_on: false,
      ignition_off: false,
      speed: false,
      power: false,
      maintenance: false,
      anchor: false,
      risk: false,
    };
    const oldVal = basePrefs[key];
    const nextVal = !oldVal;

    // Atualização otimista
    const optimistic: NotificationPrefs = { ...basePrefs, [key]: nextVal };
    setPrefs(optimistic);

    try {
      const response = await api.updateNotificationPrefs(token, { [key]: nextVal });
      const root = response?.data ?? response?.preferences ?? response;
      if (typeof root === 'object' && root !== null) {
        const updated: NotificationPrefs = {
          ignition_on: root.ignition_on !== undefined ? Boolean(root.ignition_on) : optimistic.ignition_on,
          ignition_off: root.ignition_off !== undefined ? Boolean(root.ignition_off) : optimistic.ignition_off,
          speed: (root.speed ?? root.overspeed) !== undefined ? Boolean(root.speed ?? root.overspeed) : optimistic.speed,
          power: (root.power ?? root.power_cut) !== undefined ? Boolean(root.power ?? root.power_cut) : optimistic.power,
          maintenance: root.maintenance !== undefined ? Boolean(root.maintenance) : optimistic.maintenance,
          anchor: root.anchor !== undefined ? Boolean(root.anchor) : optimistic.anchor,
          risk: root.risk !== undefined ? Boolean(root.risk) : optimistic.risk,
        };
        setPrefs(updated);
        await AsyncStorage.setItem(KEYS.NOTIF_PREFS, JSON.stringify(updated)).catch(() => {});
      } else {
        await AsyncStorage.setItem(KEYS.NOTIF_PREFS, JSON.stringify(optimistic)).catch(() => {});
      }
    } catch {
      // Se der erro, volta o botão e avisa "Não foi possível salvar"
      const reverted: NotificationPrefs = { ...basePrefs, [key]: oldVal };
      setPrefs(reverted);
      await AsyncStorage.setItem(KEYS.NOTIF_PREFS, JSON.stringify(reverted)).catch(() => {});
      setConfirmDialog({
        visible: true,
        type: 'erro',
        title: 'Aviso',
        description: 'Não foi possível salvar.',
        singleButton: true,
      });
    }
  };

  const handleSendPushTest = async () => {
    if (!token) return;
    try {
      setTestingPush(true);
      const res = await api.sendPushTest(token);

      if (res.ok && res.sent > 0) {
        setConfirmDialog({
          visible: true,
          type: 'sucesso',
          title: 'Notificação enviada!',
          description: `Disparo realizado com sucesso (${res.sent} dispositivo(s) notificado(s)).\nVerifique a barra de notificações do seu celular.`,
          singleButton: true,
        });
      } else if (res.sent === 0) {
        setConfirmDialog({
          visible: true,
          type: 'aviso',
          title: 'Nenhum celular registrado',
          description:
            `O servidor respondeu com ok, mas sent = 0.\n${res.lastError ? `Detalhes: ${res.lastError}\n\n` : ''}` +
            'Nenhum dispositivo com token FCM ativo foi encontrado para esta conta. Reabra o aplicativo para registrar o token novamente e verifique as permissões de notificação.',
          singleButton: true,
        });
      } else {
        setConfirmDialog({
          visible: true,
          type: 'erro',
          title: 'Falha no teste',
          description: res.lastError || res.message || 'Não foi possível enviar a notificação de teste.',
          singleButton: true,
        });
      }
    } catch (err: any) {
      setConfirmDialog({
        visible: true,
        type: 'erro',
        title: 'Erro de comunicação',
        description: err.message || 'Falha ao solicitar notificação de teste.',
        singleButton: true,
      });
    } finally {
      setTestingPush(false);
    }
  };

  const handleSignOut = () => {
    setConfirmDialog({
      visible: true,
      type: 'sair',
      title: 'Sair da conta?',
      description: 'Você precisará entrar de novo.',
      confirmText: 'Sair',
      onConfirm: async () => {
        setSigningOut(true);
        try {
          await signOut();
        } finally {
          setSigningOut(false);
        }
      },
    });
  };

  const handleBiometricToggle = async (value: boolean) => {
    if (value) {
      const res = await enableBiometrics();
      if (res && !res.success && res.needsPassword) {
        setConfirmDialog({
          visible: true,
          type: 'aviso',
          title: 'Ativação de biometria',
          description:
            'Para ativar a biometria, saia da sua conta e entre novamente informando sua senha.',
          singleButton: true,
        });
      }
    } else {
      setConfirmDialog({
        visible: true,
        type: 'aviso',
        title: 'Desativar biometria?',
        description: 'Os dados de login guardados no cofre seguro serão apagados e você precisará digitar sua senha.',
        confirmText: 'Desativar',
        onConfirm: async () => {
          await disableBiometrics();
        },
      });
    }
  };

  const notifItems: Array<{
    key: keyof NotificationPrefs;
    label: string;
    icon: React.ReactNode;
  }> = [
    {
      key: 'ignition_on',
      label: 'Ignição ligada',
      icon: <Key size={18} color={COLORS.black} />,
    },
    {
      key: 'ignition_off',
      label: 'Ignição desligada',
      icon: <Key size={18} color={COLORS.black} />,
    },
    {
      key: 'speed',
      label: 'Excesso de velocidade',
      icon: <Gauge size={18} color={COLORS.black} />,
    },
    {
      key: 'power',
      label: 'Energia cortada',
      icon: <Zap size={18} color={COLORS.black} />,
    },
    {
      key: 'maintenance',
      label: 'Manutenção',
      icon: <Wrench size={18} color={COLORS.black} />,
    },
    {
      key: 'anchor',
      label: 'Âncora',
      icon: <Anchor size={18} color={COLORS.black} />,
    },
    {
      key: 'risk',
      label: 'Área de risco',
      icon: <AlertTriangle size={18} color={COLORS.black} />,
    },
  ];

  return (
    <View style={styles.container}>
      {/* ─── Header Escuro ─── */}
      <View
        style={[styles.header, { paddingTop: Math.max(insets.top, 16) + 10 }]}
      >
        <Text style={styles.headerTitle}>Ajustes</Text>
        <Text style={styles.headerSubtitle}>Personalize sua experiência</Text>
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: SIZES.screenPaddingBottom + 20 + insets.bottom },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* Info do Usuário */}
        {user && (
          <View style={styles.userCard}>
            <View style={styles.userAvatar}>
              <Text style={styles.userAvatarText}>
                {(user.email || 'U').charAt(0).toUpperCase()}
              </Text>
            </View>
            <View style={styles.userInfo}>
              <Text style={styles.userName} numberOfLines={1}>
                {user.email}
              </Text>
              <Text style={styles.userRole}>Usuário Lira Tracker</Text>
            </View>
            <View style={styles.userBadge}>
              <Text style={styles.userBadgeText}>Ativo</Text>
            </View>
          </View>
        )}

        {/* ─── Seção Notificações (GET/PUT /notification-prefs) ─── */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Bell size={18} color={COLORS.black} />
            <Text style={styles.sectionTitle}>Notificações</Text>
          </View>
          <Text style={styles.sectionSubtitle}>
            Escolha sobre quais eventos você deseja ser avisado.
          </Text>

          <View style={styles.settingsCard}>
            {loadingPrefs && !prefs ? (
              <View style={styles.prefsLoading}>
                <ActivityIndicator size="small" color={COLORS.primary} />
              </View>
            ) : (
              notifItems.map((item, idx) => (
                <View key={item.key}>
                  <View style={styles.settingRow}>
                    <View style={styles.settingIcon}>{item.icon}</View>
                    <Text style={styles.settingLabel}>{item.label}</Text>
                    <Switch
                      value={Boolean(prefs?.[item.key])}
                      onValueChange={() => togglePref(item.key)}
                      trackColor={{
                        false: '#E5E7EB',
                        true: COLORS.primary,
                      }}
                      thumbColor={prefs?.[item.key] ? '#FFFFFF' : '#F3F4F6'}
                      ios_backgroundColor="#E5E7EB"
                    />
                  </View>
                  {idx < notifItems.length - 1 && (
                    <View style={styles.separator} />
                  )}
                </View>
              ))
            )}
          </View>

          {/* Botão Enviar notificação de teste */}
          <TouchableOpacity
            style={styles.testPushButton}
            activeOpacity={0.8}
            onPress={handleSendPushTest}
            disabled={testingPush}
          >
            {testingPush ? (
              <ActivityIndicator size="small" color={COLORS.onPrimary} />
            ) : (
              <Send size={16} color={COLORS.onPrimary} />
            )}
            <Text style={styles.testPushButtonText}>
              {testingPush ? 'Enviando notificação de teste...' : 'Enviar notificação de teste'}
            </Text>
          </TouchableOpacity>

          {/* Dica de Economia de Bateria */}
          <View style={styles.batteryNoticeCard}>
            <View style={styles.batteryNoticeHeader}>
              <BatteryMedium size={18} color="#92400E" />
              <Text style={styles.batteryNoticeTitle}>Economia de bateria</Text>
            </View>
            <Text style={styles.batteryNoticeText}>
              Para não perder alertas do seu veículo com a tela apagada (Xiaomi, Samsung, Motorola), desative a economia de bateria:
              {'\n\n'}
              <Text style={styles.batteryNoticeHighlight}>Configurações do Android &gt; Aplicativos &gt; Lira Tracker &gt; Bateria &gt; Sem restrições</Text>.
            </Text>
          </View>
        </View>

        {/* ─── Seção Biometria ─── */}
        <View style={styles.section}>
          <View style={styles.settingsCard}>
            {biometricsAvailable && (
              <View style={styles.settingRow}>
                <View style={styles.settingIcon}>
                  <Fingerprint size={20} color={COLORS.black} />
                </View>
                <View style={styles.settingLabelCol}>
                  <Text style={styles.settingLabel}>Entrar com biometria</Text>
                  <Text style={styles.settingDesc}>
                    Mais segurança no seu acesso
                  </Text>
                </View>
                <Switch
                  value={biometricsEnabled}
                  onValueChange={handleBiometricToggle}
                  trackColor={{
                    false: '#E5E7EB',
                    true: COLORS.primary,
                  }}
                  thumbColor={biometricsEnabled ? '#FFFFFF' : '#F3F4F6'}
                  ios_backgroundColor="#E5E7EB"
                />
              </View>
            )}
          </View>
        </View>

        {/* ─── Botão Sair (Vermelho Claro) ─── */}
        <TouchableOpacity
          style={styles.signOutButton}
          activeOpacity={0.8}
          onPress={handleSignOut}
          disabled={signingOut}
        >
          {signingOut ? (
            <ActivityIndicator size="small" color="#DC2626" />
          ) : (
            <LogOut size={20} color="#DC2626" />
          )}
          <Text style={styles.signOutText}>Sair</Text>
        </TouchableOpacity>

        {/* Rodapé de versão */}
        <Text style={styles.versionText}>Lira Tracker v1.0.0</Text>
      </ScrollView>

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

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  header: {
    backgroundColor: COLORS.black,
    paddingHorizontal: 20,
    paddingBottom: 20,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
  },
  headerTitle: {
    fontFamily: FONTS.bold,
    fontSize: 28,
    color: COLORS.textWhite,
    marginBottom: 4,
  },
  headerSubtitle: {
    fontFamily: FONTS.regular,
    fontSize: 13,
    color: '#9CA3AF',
  },
  scrollContent: {
    padding: 16,
    gap: 16,
  },
  userCard: {
    backgroundColor: COLORS.card,
    borderRadius: SIZES.cardRadius,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  userAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: COLORS.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  userAvatarText: {
    fontFamily: FONTS.bold,
    fontSize: 20,
    color: COLORS.onPrimary,
  },
  userInfo: {
    flex: 1,
  },
  userName: {
    fontFamily: FONTS.semiBold,
    fontSize: 14,
    color: COLORS.black,
  },
  userRole: {
    fontFamily: FONTS.regular,
    fontSize: 12,
    color: '#9CA3AF',
    marginTop: 2,
  },
  userBadge: {
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  userBadgeText: {
    fontFamily: FONTS.semiBold,
    fontSize: 11,
    color: '#15803D',
  },
  section: {
    gap: 8,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sectionTitle: {
    fontFamily: FONTS.bold,
    fontSize: 16,
    color: COLORS.black,
  },
  sectionSubtitle: {
    fontFamily: FONTS.regular,
    fontSize: 12.5,
    color: '#6B7280',
  },
  settingsCard: {
    backgroundColor: COLORS.card,
    borderRadius: SIZES.cardRadius,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  prefsLoading: {
    padding: 24,
    alignItems: 'center',
  },
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 14,
  },
  settingIcon: {
    width: 32,
    justifyContent: 'center',
    alignItems: 'center',
  },
  settingLabelCol: {
    flex: 1,
  },
  settingLabel: {
    fontFamily: FONTS.medium,
    fontSize: 14,
    color: COLORS.black,
    flex: 1,
  },
  settingDesc: {
    fontFamily: FONTS.regular,
    fontSize: 11.5,
    color: '#9CA3AF',
    marginTop: 1,
  },
  separator: {
    height: 1,
    backgroundColor: '#F3F4F6',
    marginLeft: 62,
  },
  signOutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: '#FEF2F2',
    borderRadius: SIZES.cardRadius,
    paddingVertical: 16,
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  signOutText: {
    fontFamily: FONTS.semiBold,
    fontSize: 15,
    color: '#DC2626',
  },
  versionText: {
    fontFamily: FONTS.regular,
    fontSize: 12,
    color: '#9CA3AF',
    textAlign: 'center',
    paddingVertical: 8,
  },
  testPushButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: COLORS.primary,
    borderRadius: SIZES.cardRadius,
    paddingVertical: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 2,
  },
  testPushButtonText: {
    fontFamily: FONTS.bold,
    fontSize: 14,
    color: COLORS.onPrimary,
  },
  batteryNoticeCard: {
    backgroundColor: '#FFFBEB',
    borderRadius: SIZES.cardRadius,
    padding: 16,
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  batteryNoticeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 6,
  },
  batteryNoticeTitle: {
    fontFamily: FONTS.bold,
    fontSize: 13,
    color: '#92400E',
  },
  batteryNoticeText: {
    fontFamily: FONTS.regular,
    fontSize: 12,
    color: '#78350F',
    lineHeight: 18,
  },
  batteryNoticeHighlight: {
    fontFamily: FONTS.semiBold,
    color: '#92400E',
  },
});