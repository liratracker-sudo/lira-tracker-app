import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
  Share,
  Linking,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import * as Clipboard from 'expo-clipboard';
import { ConfirmDialog, ConfirmDialogType } from '../../components/ConfirmDialog';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Receipt,
  CheckCircle2,
  Clock,
  AlertCircle,
  Copy,
  FileText,
  Share2,
  Check,
  FileCheck2,
  ExternalLink,
} from 'lucide-react-native';
import { COLORS, FONTS, SIZES, FONT_SCALE } from '../../constants/theme';
import { useAuth } from '../../contexts/AuthContext';
import { api, Invoice } from '../../services/api';
import { formatSaoPauloDate } from '../../utils/date';

type InvoiceFilter = 'all' | 'pending' | 'overdue' | 'paid';

function getRelativeDueLabel(dueDateIso?: string | null, status?: Invoice['status']): string | null {
  if (!dueDateIso || status === 'paid') return null;
  const raw = String(dueDateIso).trim();
  const datePart = raw.slice(0, 10);
  const m = datePart.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;

  const dueUtc = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const now = new Date();
  const todayUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const diffDays = Math.round((dueUtc - todayUtc) / 86_400_000);

  if (diffDays < 0) {
    const abs = Math.abs(diffDays);
    return abs === 1 ? 'Venceu há 1 dia' : `Venceu há ${abs} dias`;
  }
  if (diffDays === 0) return 'Vence hoje';
  if (diffDays === 1) return 'Vence amanhã';
  return `Vence em ${diffDays} dias`;
}

function StatusBadgeIcon({ status }: { status: Invoice['status'] }) {
  if (status === 'paid') return <CheckCircle2 size={13} color="#15803D" strokeWidth={2.3} />;
  if (status === 'overdue') return <Clock size={13} color="#DC2626" strokeWidth={2.3} />;
  return <Clock size={13} color="#B45309" strokeWidth={2.3} />;
}

export default function InvoicesScreen() {
  const insets = useSafeAreaInsets();
  const { token, signOut } = useAuth();

  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [filter, setFilter] = useState<InvoiceFilter>('all');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | number | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<{
    visible: boolean;
    type: ConfirmDialogType;
    title: string;
    description: string;
    singleButton?: boolean;
  }>({
    visible: false,
    type: 'sucesso',
    title: '',
    description: '',
  });

  const fetchInvoices = useCallback(async () => {
    if (!token) return;
    try {
      setError(null);
      const data = await api.getInvoices(token);
      setInvoices(data);
    } catch (err: any) {
      if (err.message?.includes('401')) {
        signOut();
        return;
      }
      setError(err.message || 'Erro ao carregar faturas.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [token, signOut]);

  useEffect(() => {
    fetchInvoices();
  }, [fetchInvoices]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    fetchInvoices();
  }, [fetchInvoices]);

  const totals = useMemo(
    () => ({
      all: invoices.length,
      pending: invoices.filter((i) => i.status === 'pending').length,
      overdue: invoices.filter((i) => i.status === 'overdue').length,
      paid: invoices.filter((i) => i.status === 'paid').length,
    }),
    [invoices]
  );

  const filteredInvoices = useMemo(() => {
    if (filter === 'all') return invoices;
    return invoices.filter((i) => i.status === filter);
  }, [invoices, filter]);

  const openExternalUrl = async (url?: string | null, fallbackMsg?: string) => {
    if (!url || !url.trim()) {
      setConfirmDialog({
        visible: true,
        type: 'aviso',
        title: 'Indisponível',
        description: fallbackMsg || 'Link de pagamento indisponível, fale com o suporte.',
        singleButton: true,
      });
      return;
    }

    try {
      const trimmed = url.trim();
      const finalUrl =
        trimmed.startsWith('http://') || trimmed.startsWith('https://')
          ? trimmed
          : `https://${trimmed}`;
      await Linking.openURL(finalUrl);
    } catch {
      setConfirmDialog({
        visible: true,
        type: 'erro',
        title: 'Erro ao abrir',
        description: 'Não foi possível abrir o link no navegador.',
        singleButton: true,
      });
    }
  };

  const handleCopyPix = async (invoiceId: string | number, pix: string) => {
    try {
      await Clipboard.setStringAsync(pix);
      try {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      } catch {}
      setCopiedId(invoiceId);
      setTimeout(() => setCopiedId((prev) => (prev === invoiceId ? null : prev)), 3000);
    } catch {
      setConfirmDialog({
        visible: true,
        type: 'erro',
        title: 'Erro',
        description: 'Não foi possível copiar o código Pix.',
        singleButton: true,
      });
    }
  };

  const handleShare = async (invoice: Invoice) => {
    try {
      const parts = [
        'Fatura Lira Tracker',
        `${invoice.title}`,
        `Vencimento: ${formatSaoPauloDate(invoice.due_date)}`,
        `Valor: R$ ${invoice.amount.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`,
      ];
      if (invoice.payment_url) {
        parts.push(`\nLink de pagamento:\n${invoice.payment_url}`);
      }
      if (invoice.pix_code) {
        parts.push(`\nPix Copia e Cola:\n${invoice.pix_code}`);
      }
      await Share.share({ message: parts.join('\n') });
    } catch {
      // ignora
    }
  };

  const handleReceipt = async (invoice: Invoice) => {
    const link = invoice.pdf_url || invoice.payment_url;
    if (link && link.trim()) {
      await openExternalUrl(link, 'Comprovante indisponível.');
      return;
    }
    setConfirmDialog({
      visible: true,
      type: 'sucesso',
      title: 'Fatura paga',
      description: `${invoice.title}\nValor: R$ ${invoice.amount.toLocaleString('pt-BR', {
        minimumFractionDigits: 2,
      })}\nVencimento: ${formatSaoPauloDate(invoice.due_date)}`,
      singleButton: true,
    });
  };

  const renderInvoiceCard = ({ item }: { item: Invoice }) => {
    const isPaid = item.status === 'paid';
    const isOverdue = item.status === 'overdue';
    const hasPix = Boolean(item.pix_code && item.pix_code.trim());
    const boletoUrl = (item.pdf_url && item.pdf_url.trim()) || (item.payment_url && item.payment_url.trim()) || null;
    const hasBoletoUrl = Boolean(boletoUrl);

    const accentColor = isPaid ? '#22C55E' : isOverdue ? '#DC2626' : '#F59E0B';
    const badgeBg = isPaid ? '#DCFCE7' : isOverdue ? '#FEE2E2' : '#FEF3C7';
    const badgeText = isPaid ? '#15803D' : isOverdue ? '#DC2626' : '#B45309';
    const statusLabel = item.status_label || (isPaid ? 'Pago' : isOverdue ? 'Vencida' : 'Pendente');
    const relDue = getRelativeDueLabel(item.due_date, item.status);
    const isCopied = copiedId === item.id;

    return (
      <View style={styles.card}>
        {/* Faixa lateral colorida */}
        <View style={[styles.cardAccent, { backgroundColor: accentColor }]} />

        <View style={styles.cardBody}>
          {/* Topo: título + subtítulo + pill de status */}
          <View style={styles.cardHeaderRow}>
            <View style={styles.cardHeaderLeft}>
              <Text style={styles.cardTitle} numberOfLines={1}>
                {item.title}
              </Text>
              <Text style={styles.cardSubtitle} numberOfLines={1}>
                {item.reference || 'Lira Tracker'}
              </Text>
            </View>

            <View style={[styles.statusPill, { backgroundColor: badgeBg }]}>
              <StatusBadgeIcon status={item.status} />
              <Text style={[styles.statusPillText, { color: badgeText }]}>
                {statusLabel}
              </Text>
            </View>
          </View>

          {/* Valor e vencimento */}
          <Text style={styles.amountText}>
            R${' '}
            {item.amount.toLocaleString('pt-BR', {
              minimumFractionDigits: 2,
            })}
          </Text>
          <Text style={styles.dueText} numberOfLines={1}>
            Venc. {formatSaoPauloDate(item.due_date)}
            {relDue ? ` • ${relDue}` : ''}
          </Text>

          {/* Ações */}
          {!isPaid ? (
            <View style={styles.actionsWrap}>
              {hasPix ? (
                <TouchableOpacity
                  style={[styles.primaryActionBtn, isCopied && styles.primaryActionBtnCopied]}
                  activeOpacity={0.85}
                  onPress={() => handleCopyPix(item.id, item.pix_code!)}
                >
                  {isCopied ? (
                    <Check size={16} color="#FFFFFF" strokeWidth={2.5} />
                  ) : (
                    <Copy size={16} color="#FFFFFF" strokeWidth={2.2} />
                  )}
                  <Text style={styles.primaryActionText}>
                    {isCopied ? 'Pix copiado!' : 'Copiar Pix'}
                  </Text>
                </TouchableOpacity>
              ) : hasBoletoUrl ? (
                <TouchableOpacity
                  style={styles.primaryActionBtn}
                  activeOpacity={0.85}
                  onPress={() => openExternalUrl(boletoUrl)}
                >
                  <ExternalLink size={16} color="#FFFFFF" strokeWidth={2.2} />
                  <Text style={styles.primaryActionText}>Pagar agora</Text>
                </TouchableOpacity>
              ) : null}

              <View style={styles.secondaryRow}>
                <TouchableOpacity
                  style={styles.secondaryBtn}
                  activeOpacity={0.8}
                  onPress={() =>
                    openExternalUrl(
                      boletoUrl,
                      'Link ou boleto indisponível no momento, fale com o suporte.'
                    )
                  }
                >
                  <FileText size={15} color="#111827" strokeWidth={2} />
                  <Text style={styles.secondaryBtnText} numberOfLines={1}>
                    Ver Boleto / Link
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.secondaryBtn}
                  activeOpacity={0.8}
                  onPress={() => handleShare(item)}
                >
                  <Share2 size={15} color="#111827" strokeWidth={2} />
                  <Text style={styles.secondaryBtnText} numberOfLines={1}>
                    Compartilhar
                  </Text>
                </TouchableOpacity>
              </View>

              {item.barcode && (
                <TouchableOpacity
                  style={styles.barcodeRow}
                  activeOpacity={0.75}
                  onPress={async () => {
                    try {
                      await Clipboard.setStringAsync(item.barcode!);
                      setConfirmDialog({
                        visible: true,
                        type: 'sucesso',
                        title: 'Copiado!',
                        description: 'Código de barras copiado para a área de transferência.',
                        singleButton: true,
                      });
                    } catch {}
                  }}
                >
                  <Text style={styles.barcodeLabel}>Cód. barras</Text>
                  <Text style={styles.barcodeValue} numberOfLines={1}>
                    {item.barcode}
                  </Text>
                  <Copy size={13} color="#9CA3AF" />
                </TouchableOpacity>
              )}
            </View>
          ) : (
            <View style={styles.actionsWrap}>
              <TouchableOpacity
                style={styles.receiptBtn}
                activeOpacity={0.8}
                onPress={() => handleReceipt(item)}
              >
                <FileCheck2 size={16} color="#111827" strokeWidth={2} />
                <Text style={styles.secondaryBtnText}>Comprovante</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      </View>
    );
  };

  const filterChips: Array<{
    key: InvoiceFilter;
    label: string;
    count?: number;
    countColor?: string;
  }> = [
    { key: 'all', label: 'Todas' },
    { key: 'pending', label: 'Pendentes', count: totals.pending, countColor: '#EF4444' },
    { key: 'overdue', label: 'Vencidas', count: totals.overdue, countColor: '#EF4444' },
    { key: 'paid', label: 'Pagas', count: totals.paid, countColor: '#22C55E' },
  ];

  return (
    <View style={styles.container}>
      {/* Header Escuro com filtros em pílula */}
      <View style={[styles.header, { paddingTop: Math.max(insets.top, 16) + 8 }]}>
        <Text style={styles.headerTitle} maxFontSizeMultiplier={FONT_SCALE.normal}>
          Faturas
        </Text>
        <Text style={styles.headerSubtitle} maxFontSizeMultiplier={FONT_SCALE.normal}>
          Gerencie seus pagamentos e cobranças
        </Text>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRow}
        >
          {filterChips.map((chip) => {
            const active = filter === chip.key;
            return (
              <TouchableOpacity
                key={chip.key}
                style={[styles.filterPill, active && styles.filterPillActive]}
                activeOpacity={0.8}
                onPress={() => {
                  setFilter(chip.key);
                  try {
                    Haptics.selectionAsync();
                  } catch {}
                }}
              >
                <Text
                  style={[
                    styles.filterPillText,
                    active && styles.filterPillTextActive,
                  ]}
                  numberOfLines={1}
                  maxFontSizeMultiplier={FONT_SCALE.compact}
                >
                  {chip.label}
                </Text>
                {chip.count !== undefined && (
                  <Text
                    style={[
                      styles.filterPillCount,
                      { color: active ? '#111827' : chip.countColor || '#9CA3AF' },
                    ]}
                    numberOfLines={1}
                    maxFontSizeMultiplier={FONT_SCALE.compact}
                  >
                    {chip.count}
                  </Text>
                )}
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {/* Conteúdo */}
      {loading ? (
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color={COLORS.primary} />
          <Text style={styles.loadingText}>Carregando faturas...</Text>
        </View>
      ) : error ? (
        <View style={styles.centerContainer}>
          <AlertCircle size={44} color="#EF4444" />
          <Text style={styles.errorTitle}>Não foi possível carregar</Text>
          <Text style={styles.errorDescription}>{error}</Text>
          <TouchableOpacity
            style={styles.retryButton}
            onPress={fetchInvoices}
            activeOpacity={0.8}
          >
            <Text style={styles.retryButtonText}>Tentar novamente</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={filteredInvoices}
          keyExtractor={(item) => String(item.id)}
          renderItem={renderInvoiceCard}
          contentContainerStyle={[
            styles.listContent,
            { paddingBottom: SIZES.screenPaddingBottom },
          ]}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={COLORS.primary}
              colors={[COLORS.primary]}
            />
          }
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Receipt size={52} color="#D1D5DB" />
              <Text style={styles.emptyTitle}>
                {filter === 'all'
                  ? 'Nenhuma fatura encontrada'
                  : 'Nenhuma fatura neste filtro'}
              </Text>
              <Text style={styles.emptySubtitle}>
                {filter === 'all'
                  ? 'Suas faturas aparecerão aqui quando disponíveis.'
                  : 'Toque em "Todas" para ver o histórico completo.'}
              </Text>
            </View>
          }
        />
      )}

      <ConfirmDialog
        visible={confirmDialog.visible}
        type={confirmDialog.type}
        title={confirmDialog.title}
        description={confirmDialog.description}
        singleButton={confirmDialog.singleButton}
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
    backgroundColor: '#F2F3F5',
  },
  header: {
    backgroundColor: '#0A0A0A',
    paddingHorizontal: 18,
    paddingBottom: 14,
  },
  headerTitle: {
    fontFamily: FONTS.bold,
    fontSize: 26,
    color: '#FFFFFF',
    marginBottom: 2,
  },
  headerSubtitle: {
    fontFamily: FONTS.regular,
    fontSize: 13,
    color: '#9CA3AF',
    marginBottom: 14,
  },
  filterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingRight: 8,
  },
  filterPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: '#18181B',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  filterPillActive: {
    backgroundColor: '#FFFFFF',
    borderColor: '#FFFFFF',
  },
  filterPillText: {
    fontFamily: FONTS.semiBold,
    fontSize: 12.5,
    color: '#9CA3AF',
  },
  filterPillTextActive: {
    color: '#0A0A0A',
  },
  filterPillCount: {
    fontFamily: FONTS.bold,
    fontSize: 12,
  },
  listContent: {
    padding: 14,
    gap: 12,
  },
  card: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  cardAccent: {
    width: 5,
  },
  cardBody: {
    flex: 1,
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  cardHeaderLeft: {
    flex: 1,
  },
  cardTitle: {
    fontFamily: FONTS.bold,
    fontSize: 15,
    color: '#111827',
  },
  cardSubtitle: {
    fontFamily: FONTS.regular,
    fontSize: 12.5,
    color: '#6B7280',
    marginTop: 2,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  statusPillText: {
    fontFamily: FONTS.semiBold,
    fontSize: 11.5,
  },
  amountText: {
    fontFamily: FONTS.extraBold,
    fontSize: 21,
    color: '#111827',
    marginTop: 10,
  },
  dueText: {
    fontFamily: FONTS.regular,
    fontSize: 12,
    color: '#4B5563',
    marginTop: 2,
  },
  actionsWrap: {
    marginTop: 12,
    gap: 8,
  },
  primaryActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.primary,
    borderRadius: 10,
    height: 44,
  },
  primaryActionBtnCopied: {
    backgroundColor: '#16A34A',
  },
  primaryActionText: {
    fontFamily: FONTS.bold,
    fontSize: 14,
    color: '#FFFFFF',
  },
  secondaryRow: {
    flexDirection: 'row',
    gap: 8,
  },
  secondaryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#F3F4F6',
    borderRadius: 10,
    height: 40,
    paddingHorizontal: 8,
  },
  receiptBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: '#F3F4F6',
    borderRadius: 10,
    height: 42,
  },
  secondaryBtnText: {
    fontFamily: FONTS.semiBold,
    fontSize: 12.5,
    color: '#111827',
  },
  barcodeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F9FAFB',
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 10,
    gap: 8,
  },
  barcodeLabel: {
    fontFamily: FONTS.medium,
    fontSize: 11,
    color: '#6B7280',
  },
  barcodeValue: {
    flex: 1,
    fontFamily: FONTS.regular,
    fontSize: 11,
    color: '#374151',
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 32,
  },
  loadingText: {
    fontFamily: FONTS.medium,
    fontSize: 14,
    color: '#6B7280',
    marginTop: 12,
  },
  errorTitle: {
    fontFamily: FONTS.bold,
    fontSize: 18,
    color: COLORS.black,
    marginTop: 14,
    marginBottom: 6,
  },
  errorDescription: {
    fontFamily: FONTS.regular,
    fontSize: 13,
    color: '#6B7280',
    textAlign: 'center',
    marginBottom: 20,
  },
  emptyContainer: {
    alignItems: 'center',
    paddingVertical: 60,
    paddingHorizontal: 24,
  },
  emptyTitle: {
    fontFamily: FONTS.bold,
    fontSize: 17,
    color: COLORS.black,
    marginTop: 14,
    marginBottom: 6,
  },
  emptySubtitle: {
    fontFamily: FONTS.regular,
    fontSize: 13,
    color: '#6B7280',
    textAlign: 'center',
  },
  retryButton: {
    backgroundColor: COLORS.primary,
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 12,
  },
  retryButtonText: {
    fontFamily: FONTS.bold,
    fontSize: 14,
    color: COLORS.onPrimary,
  },
});
