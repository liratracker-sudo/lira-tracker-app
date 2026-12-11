import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  ActivityIndicator,
  ScrollView,
  Share,
  Platform,
  Switch,
} from 'react-native';
import { BlurView } from 'expo-blur';
import * as Haptics from 'expo-haptics';
import * as Clipboard from 'expo-clipboard';
import {
  X,
  Share2,
  Clock,
  Link2,
  Trash2,
  Copy,
  Check,
  AlertCircle,
  ExternalLink,
  ShieldAlert,
} from 'lucide-react-native';
import { COLORS, FONTS } from '../constants/theme';
import { api, ShareLink } from '../services/api';

interface ShareModalProps {
  visible: boolean;
  onClose: () => void;
  vehicleId: string | number;
  vehiclePlate: string;
  vehicleModel?: string | null;
  token: string | null;
}

const DURATION_OPTIONS = [
  { label: '1 hora', hours: 1 as const, desc: 'Válido por 1 hora a partir de agora' },
  { label: '24 horas', hours: 24 as const, desc: 'Válido por 1 dia completo' },
  { label: '7 dias', hours: 168 as const, desc: 'Válido por 1 semana inteira' },
];

function formatExpiresAt(expiresAtStr: string): string {
  try {
    const d = new Date(expiresAtStr);
    if (isNaN(d.getTime())) return expiresAtStr;
    const now = new Date();
    const diffMs = d.getTime() - now.getTime();
    if (diffMs <= 0) return 'Expirado';

    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const hours = String(d.getHours()).padStart(2, '0');
    const mins = String(d.getMinutes()).padStart(2, '0');
    const formattedDate = `${day}/${month} às ${hours}:${mins}`;

    const diffHrs = Math.floor(diffMs / (1000 * 60 * 60));
    const diffMins = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));

    let remaining = '';
    if (diffHrs >= 24) {
      const days = Math.floor(diffHrs / 24);
      remaining = `${days}d restante${days > 1 ? 's' : ''}`;
    } else if (diffHrs > 0) {
      remaining = `${diffHrs}h ${diffMins}m restantes`;
    } else {
      remaining = `${diffMins}m restantes`;
    }

    return `${formattedDate} (${remaining})`;
  } catch {
    return expiresAtStr;
  }
}

export function ShareModal({
  visible,
  onClose,
  vehicleId,
  vehiclePlate,
  vehicleModel,
  token,
}: ShareModalProps) {
  const [activeTab, setActiveTab] = useState<'create' | 'links'>('create');
  const [loadingHours, setLoadingHours] = useState<number | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [allowBlock, setAllowBlock] = useState(false);

  const [links, setLinks] = useState<ShareLink[]>([]);
  const [loadingLinks, setLoadingLinks] = useState(false);
  const [cancellingId, setCancellingId] = useState<string | number | null>(null);
  const [copiedId, setCopiedId] = useState<string | number | null>(null);

  const vehicleName = vehicleModel
    ? `${vehicleModel} (${vehiclePlate})`
    : vehiclePlate;

  // Carrega links ativos do veículo
  const fetchLinks = useCallback(async () => {
    if (!token) return;
    try {
      setLoadingLinks(true);
      const allLinks = await api.getShareLinks(token);
      const filtered = allLinks.filter(
        (l) => String(l.vehicle_id) === String(vehicleId)
      );
      setLinks(filtered);
    } catch (err: any) {
      console.warn('[ShareModal] Erro ao buscar links:', err);
    } finally {
      setLoadingLinks(false);
    }
  }, [token, vehicleId]);

  useEffect(() => {
    if (visible) {
      setErrorMessage(null);
      setAllowBlock(false);
      fetchLinks();
    }
  }, [visible, fetchLinks]);

  // Criação do link
  const handleSelectDuration = async (hours: 1 | 24 | 168) => {
    if (!token) return;
    try {
      setLoadingHours(hours);
      setErrorMessage(null);
      try {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      } catch {}

      const res = await api.createShareLink(token, {
        vehicle_id: vehicleId,
        hours,
        ...(allowBlock ? { allow_block: true } : {}),
      });

      if (res?.error) {
        setErrorMessage(res.error);
        return;
      }

      if (!res?.url) {
        setErrorMessage('Servidor não retornou a URL do link.');
        return;
      }

      try {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      } catch {}

      // Atualiza lista em segundo plano
      fetchLinks();

      // Abre o compartilhar nativo do Android
      await Share.share({
        message: `Acompanhe a localização de ${vehicleName} ao vivo: ${res.url}`,
        url: res.url,
      });

      onClose();
    } catch (err: any) {
      console.warn('[ShareModal] Erro ao criar link:', err);
      const msg = err?.message || 'Erro ao gerar link de compartilhamento.';
      setErrorMessage(msg);
    } finally {
      setLoadingHours(null);
    }
  };

  // Cancelamento de link
  const handleCancelLink = async (id: string | number) => {
    if (!token) return;
    try {
      setCancellingId(id);
      try {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      } catch {}

      await api.deleteShareLink(token, id);
      setLinks((prev) => prev.filter((l) => String(l.id) !== String(id)));

      try {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      } catch {}
    } catch (err: any) {
      console.warn('[ShareModal] Erro ao cancelar link:', err);
      const msg = err?.message || 'Não foi possível cancelar o link.';
      setErrorMessage(msg);
    } finally {
      setCancellingId(null);
    }
  };

  const handleCopyLink = async (url: string, id: string | number) => {
    try {
      await Clipboard.setStringAsync(url);
      setCopiedId(id);
      try {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      } catch {}
      setTimeout(() => setCopiedId(null), 2000);
    } catch {}
  };

  const handleReShare = async (url: string) => {
    try {
      await Share.share({
        message: `Acompanhe a localização de ${vehicleName} ao vivo: ${url}`,
        url,
      });
    } catch {}
  };

  if (!visible) return null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <TouchableOpacity
          style={StyleSheet.absoluteFillObject}
          activeOpacity={1}
          onPress={onClose}
        >
          <BlurView intensity={30} tint="dark" style={StyleSheet.absoluteFill} />
        </TouchableOpacity>

        <View style={styles.dialogCard}>
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.headerTitleWrap}>
              <Text style={styles.headerTitle}>Compartilhar localização</Text>
              <Text style={styles.headerSubtitle} numberOfLines={1}>
                {vehicleName}
              </Text>
            </View>
            <TouchableOpacity
              style={styles.closeBtn}
              onPress={onClose}
              activeOpacity={0.7}
            >
              <X size={20} color="#6B7280" />
            </TouchableOpacity>
          </View>

          {/* Abas: Opções / Links Ativos */}
          <View style={styles.tabsRow}>
            <TouchableOpacity
              style={[
                styles.tabBtn,
                activeTab === 'create' && styles.tabBtnActive,
              ]}
              onPress={() => {
                setActiveTab('create');
                setErrorMessage(null);
              }}
              activeOpacity={0.8}
            >
              <Share2
                size={15}
                color={activeTab === 'create' ? COLORS.black : '#6B7280'}
              />
              <Text
                style={[
                  styles.tabBtnText,
                  activeTab === 'create' && styles.tabBtnTextActive,
                ]}
              >
                Novo link
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.tabBtn,
                activeTab === 'links' && styles.tabBtnActive,
              ]}
              onPress={() => {
                setActiveTab('links');
                setErrorMessage(null);
                fetchLinks();
              }}
              activeOpacity={0.8}
            >
              <Link2
                size={15}
                color={activeTab === 'links' ? COLORS.black : '#6B7280'}
              />
              <Text
                style={[
                  styles.tabBtnText,
                  activeTab === 'links' && styles.tabBtnTextActive,
                ]}
              >
                Links ativos {links.length > 0 ? `(${links.length})` : ''}
              </Text>
            </TouchableOpacity>
          </View>

          {/* Mensagem de Erro (se houver) */}
          {errorMessage && (
            <View style={styles.errorBox}>
              <AlertCircle size={16} color="#DC2626" />
              <Text style={styles.errorText}>{errorMessage}</Text>
            </View>
          )}

          {/* Conteúdo da Aba */}
          {activeTab === 'create' ? (
            <View style={styles.contentWrap}>
              <TouchableOpacity
                style={[styles.allowBlockCard, allowBlock && styles.allowBlockCardActive]}
                activeOpacity={0.8}
                onPress={() => setAllowBlock((prev) => !prev)}
                disabled={loadingHours !== null}
              >
                <View style={[styles.allowBlockIconWrap, allowBlock && styles.allowBlockIconWrapActive]}>
                  <ShieldAlert size={18} color={allowBlock ? '#DC2626' : '#6B7280'} />
                </View>
                <Text style={styles.allowBlockText}>
                  Permitir bloquear/desbloquear por este link
                </Text>
                <Switch
                  value={allowBlock}
                  onValueChange={setAllowBlock}
                  disabled={loadingHours !== null}
                  trackColor={{ false: '#D1D5DB', true: '#FCA5A5' }}
                  thumbColor={allowBlock ? '#DC2626' : '#F9FAFB'}
                />
              </TouchableOpacity>

              <Text style={styles.promptText}>
                Escolha o tempo de validade do link ao vivo:
              </Text>

              <View style={styles.optionsList}>
                {DURATION_OPTIONS.map((opt) => {
                  const isLoading = loadingHours === opt.hours;
                  return (
                    <TouchableOpacity
                      key={opt.hours}
                      style={[
                        styles.optionCard,
                        isLoading && styles.optionCardLoading,
                      ]}
                      activeOpacity={0.85}
                      disabled={loadingHours !== null}
                      onPress={() => handleSelectDuration(opt.hours)}
                    >
                      <View style={styles.optionIconWrap}>
                        <Clock size={20} color={COLORS.onPrimary} />
                      </View>
                      <View style={styles.optionInfo}>
                        <Text style={styles.optionTitle}>{opt.label}</Text>
                        <Text style={styles.optionDesc}>{opt.desc}</Text>
                      </View>
                      {isLoading ? (
                        <ActivityIndicator size="small" color={COLORS.black} />
                      ) : (
                        <View style={styles.shareBadge}>
                          <Share2 size={14} color={COLORS.black} />
                        </View>
                      )}
                    </TouchableOpacity>
                  );
                })}
              </View>

              {links.length > 0 && (
                <TouchableOpacity
                  style={styles.activeLinksShortcut}
                  onPress={() => setActiveTab('links')}
                  activeOpacity={0.7}
                >
                  <Link2 size={14} color="#4B5563" />
                  <Text style={styles.activeLinksShortcutText}>
                    Este veículo já possui {links.length} link{links.length > 1 ? 's' : ''} ativo{links.length > 1 ? 's' : ''}. Gerenciar
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          ) : (
            <View style={styles.contentWrap}>
              {loadingLinks ? (
                <View style={styles.loadingCenter}>
                  <ActivityIndicator size="small" color={COLORS.primary} />
                  <Text style={styles.loadingLinksText}>Carregando links ativos...</Text>
                </View>
              ) : links.length === 0 ? (
                <View style={styles.emptyCenter}>
                  <Link2 size={32} color="#9CA3AF" />
                  <Text style={styles.emptyTitle}>Nenhum link ativo</Text>
                  <Text style={styles.emptySubtitle}>
                    Este veículo não possui nenhum link de compartilhamento ao vivo ativo no momento.
                  </Text>
                  <TouchableOpacity
                    style={styles.createLinkBtn}
                    onPress={() => setActiveTab('create')}
                    activeOpacity={0.85}
                  >
                    <Text style={styles.createLinkBtnText}>Criar link agora</Text>
                  </TouchableOpacity>
                </View>
              ) : (
                <ScrollView
                  style={styles.linksScroll}
                  showsVerticalScrollIndicator={false}
                >
                  {links.map((link) => {
                    const isCancelling = cancellingId === link.id;
                    const isCopied = copiedId === link.id;
                    return (
                      <View key={link.id} style={styles.linkCard}>
                        <View style={styles.linkHeaderRow}>
                          <View style={styles.linkUrlWrap}>
                            <Text style={styles.linkUrlText} numberOfLines={1}>
                              {link.url}
                            </Text>
                            <Text style={styles.linkExpiresText}>
                              {formatExpiresAt(link.expires_at)}
                            </Text>
                          </View>
                        </View>

                        <View style={styles.linkActionsRow}>
                          <TouchableOpacity
                            style={styles.linkActionBtn}
                            onPress={() => handleCopyLink(link.url, link.id)}
                            activeOpacity={0.75}
                          >
                            {isCopied ? (
                              <>
                                <Check size={14} color="#10B981" />
                                <Text style={[styles.linkActionText, { color: '#10B981' }]}>
                                  Copiado!
                                </Text>
                              </>
                            ) : (
                              <>
                                <Copy size={14} color="#4B5563" />
                                <Text style={styles.linkActionText}>Copiar</Text>
                              </>
                            )}
                          </TouchableOpacity>

                          <TouchableOpacity
                            style={styles.linkActionBtn}
                            onPress={() => handleReShare(link.url)}
                            activeOpacity={0.75}
                          >
                            <ExternalLink size={14} color="#4B5563" />
                            <Text style={styles.linkActionText}>Enviar</Text>
                          </TouchableOpacity>

                          <TouchableOpacity
                            style={[
                              styles.cancelBtn,
                              isCancelling && { opacity: 0.6 },
                            ]}
                            onPress={() => handleCancelLink(link.id)}
                            disabled={isCancelling}
                            activeOpacity={0.8}
                          >
                            {isCancelling ? (
                              <ActivityIndicator size="small" color="#DC2626" />
                            ) : (
                              <>
                                <Trash2 size={14} color="#DC2626" />
                                <Text style={styles.cancelBtnText}>Cancelar</Text>
                              </>
                            )}
                          </TouchableOpacity>
                        </View>
                      </View>
                    );
                  })}
                </ScrollView>
              )}
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  dialogCard: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.2,
    shadowRadius: 20,
    elevation: 10,
    maxHeight: '85%',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  headerTitleWrap: {
    flex: 1,
    paddingRight: 10,
  },
  headerTitle: {
    fontFamily: FONTS.bold,
    fontSize: 18,
    color: COLORS.black,
  },
  headerSubtitle: {
    fontFamily: FONTS.medium,
    fontSize: 13,
    color: '#6B7280',
    marginTop: 2,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#F3F4F6',
    justifyContent: 'center',
    alignItems: 'center',
  },
  tabsRow: {
    flexDirection: 'row',
    backgroundColor: '#F3F4F6',
    borderRadius: 14,
    padding: 4,
    gap: 4,
    marginBottom: 16,
  },
  tabBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
    borderRadius: 10,
  },
  tabBtnActive: {
    backgroundColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 2,
    elevation: 2,
  },
  tabBtnText: {
    fontFamily: FONTS.medium,
    fontSize: 13,
    color: '#6B7280',
  },
  tabBtnTextActive: {
    fontFamily: FONTS.bold,
    color: COLORS.black,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FEE2E2',
    padding: 10,
    borderRadius: 12,
    marginBottom: 12,
  },
  errorText: {
    flex: 1,
    fontFamily: FONTS.medium,
    fontSize: 12,
    color: '#DC2626',
  },
  contentWrap: {
    gap: 12,
  },
  allowBlockCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F9FAFB',
    borderWidth: 1.5,
    borderColor: '#E5E7EB',
    borderRadius: 14,
    paddingVertical: 10,
    paddingHorizontal: 12,
    gap: 10,
  },
  allowBlockCardActive: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FCA5A5',
  },
  allowBlockIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#E5E7EB',
    justifyContent: 'center',
    alignItems: 'center',
  },
  allowBlockIconWrapActive: {
    backgroundColor: '#FEE2E2',
  },
  allowBlockText: {
    flex: 1,
    fontFamily: FONTS.medium,
    fontSize: 13,
    color: COLORS.black,
    lineHeight: 18,
  },
  promptText: {
    fontFamily: FONTS.regular,
    fontSize: 13,
    color: '#4B5563',
  },
  optionsList: {
    gap: 10,
  },
  optionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F9FAFB',
    borderWidth: 1.5,
    borderColor: '#E5E7EB',
    borderRadius: 16,
    padding: 14,
    gap: 12,
  },
  optionCardLoading: {
    opacity: 0.7,
  },
  optionIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: COLORS.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  optionInfo: {
    flex: 1,
  },
  optionTitle: {
    fontFamily: FONTS.bold,
    fontSize: 15,
    color: COLORS.black,
  },
  optionDesc: {
    fontFamily: FONTS.regular,
    fontSize: 12,
    color: '#6B7280',
    marginTop: 2,
  },
  shareBadge: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    justifyContent: 'center',
    alignItems: 'center',
  },
  activeLinksShortcut: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
  },
  activeLinksShortcutText: {
    fontFamily: FONTS.medium,
    fontSize: 12,
    color: '#4B5563',
    textDecorationLine: 'underline',
  },
  loadingCenter: {
    paddingVertical: 30,
    alignItems: 'center',
    gap: 10,
  },
  loadingLinksText: {
    fontFamily: FONTS.medium,
    fontSize: 13,
    color: '#6B7280',
  },
  emptyCenter: {
    paddingVertical: 26,
    alignItems: 'center',
    gap: 8,
  },
  emptyTitle: {
    fontFamily: FONTS.bold,
    fontSize: 15,
    color: COLORS.black,
    marginTop: 4,
  },
  emptySubtitle: {
    fontFamily: FONTS.regular,
    fontSize: 12,
    color: '#6B7280',
    textAlign: 'center',
    paddingHorizontal: 16,
    lineHeight: 18,
  },
  createLinkBtn: {
    marginTop: 10,
    backgroundColor: COLORS.primary,
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 12,
  },
  createLinkBtnText: {
    fontFamily: FONTS.bold,
    fontSize: 13,
    color: COLORS.onPrimary,
  },
  linksScroll: {
    maxHeight: 280,
  },
  linkCard: {
    backgroundColor: '#F9FAFB',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 14,
    padding: 12,
    marginBottom: 8,
    gap: 10,
  },
  linkHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  linkUrlWrap: {
    flex: 1,
  },
  linkUrlText: {
    fontFamily: FONTS.bold,
    fontSize: 13,
    color: COLORS.black,
    letterSpacing: 0.2,
  },
  linkExpiresText: {
    fontFamily: FONTS.regular,
    fontSize: 11,
    color: '#6B7280',
    marginTop: 3,
  },
  linkActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 8,
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
    paddingTop: 8,
  },
  linkActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 5,
    paddingHorizontal: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 8,
  },
  linkActionText: {
    fontFamily: FONTS.medium,
    fontSize: 12,
    color: '#374151',
  },
  cancelBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 5,
    paddingHorizontal: 10,
    backgroundColor: '#FEE2E2',
    borderRadius: 8,
  },
  cancelBtnText: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    color: '#DC2626',
  },
});
