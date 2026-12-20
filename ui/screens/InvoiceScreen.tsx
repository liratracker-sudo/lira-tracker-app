import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../contexts/AuthContext';
import { Invoice, api } from '../../services/api';
import { formatSaoPauloDate } from '../../utils/date';
import { Palette, LIST_BOTTOM_PADDING, MIN_TOUCH } from '../theme/theme';
import { useTheme } from '../theme/ThemeContext';
import { formatCurrencyBRL } from '../adapters';
import { Card, ErrorBanner, GhostButton, PrimaryButton, ScreenHeader } from '../components/ui';

function openCompanySupport(
  brand: { name?: string | null; support_phone?: string | null; support_email?: string | null } | null,
  subject: string
) {
  const digits = (brand?.support_phone ?? '').replace(/\D/g, '');
  if (digits.length >= 10) {
    const full = digits.startsWith('55') ? digits : `55${digits}`;
    const url = `https://wa.me/${full}?text=${encodeURIComponent(subject)}`;
    void Linking.openURL(url).catch(() => {});
    return;
  }
  if (brand?.support_email) {
    void Linking.openURL(
      `mailto:${brand.support_email}?subject=${encodeURIComponent('Suporte financeiro')}&body=${encodeURIComponent(subject)}`
    ).catch(() => {});
    return;
  }
  Alert.alert(
    'Atendimento',
    `Entre em contato com a central ${brand?.name || 'da sua empresa'} para obter suporte sobre sua fatura.`
  );
}

export function InvoiceScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { token, brand } = useAuth();

  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const load = useCallback(
    async (isRefresh = false) => {
      if (!token) return;
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        const list = await api.getInvoices(token);
        setInvoices(list);
      } catch (err: any) {
        setError(err?.message || 'Não foi possível carregar as faturas.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [token]
  );

  useEffect(() => {
    void load();
  }, [load]);

  const openInvoice = useMemo(
    () =>
      invoices.find((i) => i.status === 'overdue') ??
      invoices.find((i) => i.status === 'pending') ??
      null,
    [invoices]
  );

  const previousInvoices = useMemo(
    () => invoices.filter((i) => i.id !== openInvoice?.id),
    [invoices, openInvoice]
  );

  const handleCopyPix = async (inv: Invoice) => {
    if (!inv.pix_code) return;
    await Clipboard.setStringAsync(inv.pix_code);
    setCopiedId(String(inv.id));
    setTimeout(() => setCopiedId(null), 2500);
    Alert.alert('Pix copiado', 'Cole o código no aplicativo do seu banco para pagar.');
  };

  const handleOpenUrl = async (url: string | null | undefined, label: string) => {
    if (!url) {
      Alert.alert(label, 'Link de pagamento ainda não disponível para esta fatura.');
      return;
    }
    try {
      await Linking.openURL(url);
    } catch {
      Alert.alert('Erro', 'Não foi possível abrir o link de pagamento.');
    }
  };

  return (
    <View style={{ flex: 1 }}>
      <ScreenHeader title="Fatura" subtitle="Acompanhe e pague seu plano" />
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => load(true)}
            tintColor={colors.primary}
            colors={[colors.primary]}
          />
        }
      >
        {error ? <ErrorBanner message={error} onRetry={() => load()} /> : null}

        {loading && invoices.length === 0 ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" color={colors.primary} />
            <Text style={styles.muted}>Carregando faturas...</Text>
          </View>
        ) : !openInvoice && previousInvoices.length === 0 && !error ? (
          <Card style={styles.emptyCard}>
            <Ionicons name="receipt-outline" size={38} color={colors.muted} />
            <Text style={styles.sectionTitle}>Nenhuma fatura encontrada</Text>
            <Text style={[styles.muted, { textAlign: 'center' }]}>
              Quando houver cobranças vinculadas à sua conta, elas aparecerão aqui.
            </Text>
          </Card>
        ) : null}

        {openInvoice ? (
          <>
            <View style={styles.openCard}>
              <Text style={styles.openLabel}>
                {openInvoice.status === 'overdue' ? 'Fatura em atraso' : 'Fatura em aberto'}
              </Text>
              <Text style={styles.amount}>{formatCurrencyBRL(openInvoice.amount)}</Text>
              <View style={styles.rowBetween}>
                <Text style={styles.openSub}>
                  {openInvoice.reference || openInvoice.title}
                </Text>
                <Text style={styles.openSub}>
                  Vencimento: {openInvoice.due_date ? formatSaoPauloDate(openInvoice.due_date) : '—'}
                </Text>
              </View>
            </View>

            {openInvoice.payment_url ? (
              <PrimaryButton
                label="Pagar fatura"
                icon="qr-code"
                onPress={() => handleOpenUrl(openInvoice.payment_url, 'Pagamento')}
              />
            ) : null}

            {openInvoice.pix_code ? (
              <Card>
                <Text style={styles.sectionTitle}>Pix copia e cola</Text>
                <Text style={styles.pix} selectable>
                  {openInvoice.pix_code}
                </Text>
                <GhostButton
                  label={copiedId === String(openInvoice.id) ? 'Código copiado!' : 'Copiar código'}
                  icon={copiedId === String(openInvoice.id) ? 'checkmark' : 'copy'}
                  onPress={() => handleCopyPix(openInvoice)}
                />
              </Card>
            ) : null}
          </>
        ) : null}

        {previousInvoices.length > 0 ? (
          <>
            <Text style={styles.sectionTitle}>Faturas anteriores</Text>
            <View style={{ gap: 12 }}>
              {previousInvoices.map((f) => {
                const isPaid = f.status === 'paid';
                const linkUrl = f.pdf_url || f.payment_url;
                return (
                  <Card key={String(f.id)} style={styles.prevRow}>
                    <Ionicons
                      name={isPaid ? 'checkmark-circle' : 'alert-circle'}
                      size={26}
                      color={isPaid ? colors.green : colors.primary}
                    />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.prevLabel}>
                        {f.reference || f.title}
                      </Text>
                      <Text style={styles.muted}>
                        {f.due_date ? formatSaoPauloDate(f.due_date) : '—'} · {f.status_label}
                      </Text>
                    </View>
                    <Text style={styles.prevAmount}>{formatCurrencyBRL(f.amount)}</Text>
                    {linkUrl ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Segunda via de ${f.reference || f.title}`}
                        hitSlop={8}
                        onPress={() => handleOpenUrl(linkUrl, '2ª via')}
                        style={({ pressed }) => [styles.secondCopy, pressed && styles.pressed]}
                      >
                        <Text style={styles.secondCopyText}>2ª via</Text>
                      </Pressable>
                    ) : null}
                  </Card>
                );
              })}
            </View>
          </>
        ) : null}

        <GhostButton
          label="Precisa de ajuda com a fatura?"
          icon="headset"
          onPress={() =>
            openCompanySupport(brand, 'Olá! Preciso de ajuda com minha fatura.')
          }
        />
      </ScrollView>
    </View>
  );
}

function createStyles(colors: Palette) {
  return StyleSheet.create({
    content: { padding: 16, paddingTop: 6, paddingBottom: LIST_BOTTOM_PADDING, gap: 16 },
    center: { paddingVertical: 30, alignItems: 'center', gap: 10 },
    emptyCard: { alignItems: 'center', gap: 8, paddingVertical: 28 },
    openCard: { backgroundColor: colors.primary, borderRadius: 24, padding: 22, gap: 8 },
    openLabel: { color: '#FFD9DC', fontWeight: '700' },
    amount: { color: '#fff', fontSize: 42, fontWeight: '900' },
    openSub: { color: '#FFE9EA', fontWeight: '700', flexShrink: 1 },
    rowBetween: { flexDirection: 'row', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' },
    sectionTitle: { fontSize: 18, fontWeight: '900', color: colors.text },
    pix: { color: colors.muted, fontSize: 13, lineHeight: 19, marginVertical: 10 },
    muted: { color: colors.muted, fontSize: 13.5, lineHeight: 19 },
    prevRow: { flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' },
    prevLabel: { fontWeight: '800', color: colors.text, fontSize: 15.5 },
    prevAmount: { fontWeight: '900', color: colors.text },
    secondCopy: {
      minHeight: MIN_TOUCH,
      minWidth: 64,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 10,
    },
    secondCopyText: { color: colors.primary, fontWeight: '800' },
    pressed: { opacity: 0.75 },
  });
}
