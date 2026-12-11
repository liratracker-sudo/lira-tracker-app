import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Linking, Alert } from 'react-native';
import Svg, { Circle, Path, Rect, Line } from 'react-native-svg';
import { ReceiptText, MessageSquare, RefreshCw } from 'lucide-react-native';
import { COLORS, FONTS } from '../constants/theme';

export interface BillingBlockedInfo {
  message?: string | null;
  paymentUrl?: string | null;
  supportPhone?: string | null;
  supportEmail?: string | null;
  companyName?: string | null;
}

interface BillingBlockedCardProps {
  info: BillingBlockedInfo;
  onViewInvoices: () => void;
  onRetry?: () => void;
}

function SuspendedIllustration({ accent }: { accent: string }) {
  return (
    <Svg width={132} height={116} viewBox="0 0 132 116">
      {/* Soft overlapping background circles */}
      <Circle cx={50} cy={66} r={34} fill={accent} fillOpacity={0.12} />
      <Circle cx={84} cy={40} r={24} fill={accent} fillOpacity={0.1} />

      {/* Outer Shield */}
      <Path
        d="M62 18 L92 28 V55 C92 75 79 90 62 97 C45 90 32 75 32 55 V28 Z"
        fill="#FFFFFF"
        stroke={accent}
        strokeWidth={3.2}
        strokeLinejoin="round"
      />
      {/* Inner Shield */}
      <Path
        d="M62 25 L85 33 V54 C85 70 75 82 62 88 C49 82 39 70 39 54 V33 Z"
        fill={accent}
        fillOpacity={0.1}
        stroke={accent}
        strokeWidth={1.6}
        strokeOpacity={0.55}
        strokeLinejoin="round"
      />

      {/* Car silhouette inside shield */}
      <Path
        d="M49 54 L53 45 C53.8 43.4 55.2 42.5 57 42.5 H67 C68.8 42.5 70.2 43.4 71 45 L75 54 H49 Z"
        fill={accent}
      />
      <Rect x={46} y={53} width={32} height={12} rx={4} fill={accent} />
      <Path d="M52 52.5 L55 46.5 H69 L72 52.5 Z" fill="#FFFFFF" />
      <Circle cx={53} cy={59} r={2.3} fill="#FFFFFF" />
      <Circle cx={71} cy={59} r={2.3} fill="#FFFFFF" />
      <Rect x={49} y={64} width={5.5} height={4.5} rx={1.8} fill={accent} />
      <Rect x={69.5} y={64} width={5.5} height={4.5} rx={1.8} fill={accent} />

      {/* Warning triangle badge (top-right) */}
      <Path
        d="M95 16 L112 44 C113 45.6 111.8 47.6 110 47.6 H80 C78.2 47.6 77 45.6 78 44 L95 16 Z"
        fill={accent}
        fillOpacity={0.16}
        stroke={accent}
        strokeWidth={2.6}
        strokeLinejoin="round"
      />
      <Line x1={95} y1={27} x2={95} y2={36.5} stroke={accent} strokeWidth={2.8} strokeLinecap="round" />
      <Circle cx={95} cy={41.8} r={1.8} fill={accent} />

      {/* Credit card badge (bottom-right) */}
      <Rect
        x={68}
        y={69}
        width={42}
        height={28}
        rx={5}
        fill="#FFFFFF"
        stroke={accent}
        strokeWidth={2.6}
      />
      <Rect x={68} y={76} width={42} height={5.5} fill={accent} fillOpacity={0.22} />
      <Line x1={74} y1={89} x2={87} y2={89} stroke={accent} strokeWidth={2.4} strokeLinecap="round" />
      <Circle cx={100} cy={89} r={2.5} fill={accent} />

      {/* Small accent dot below shield */}
      <Circle cx={62} cy={108} r={4.2} fill={accent} />
    </Svg>
  );
}

export function BillingBlockedCard({ info, onViewInvoices, onRetry }: BillingBlockedCardProps) {
  const accent = COLORS.primary || '#DC2626';

  const handleSupport = async () => {
    const digits = (info.supportPhone ?? '').replace(/\D/g, '');
    const msg = encodeURIComponent(
      'Olá! Meu acesso ao rastreamento está suspenso por pendência financeira e preciso de ajuda para regularizar.'
    );
    if (digits.length >= 10) {
      const fullPhone = digits.startsWith('55') ? digits : `55${digits}`;
      const url = `https://wa.me/${fullPhone}?text=${msg}`;
      try {
        await Linking.openURL(url);
        return;
      } catch {}
    }
    if (info.supportEmail) {
      try {
        await Linking.openURL(
          `mailto:${info.supportEmail}?subject=${encodeURIComponent('Regularização de acesso')}&body=${msg}`
        );
        return;
      } catch {}
    }
    Alert.alert(
      'Falar com suporte',
      `Entre em contato com a central ${info.companyName || 'de rastreamento'} pelo WhatsApp para regularizar sua fatura.`,
      [
        { text: 'Ver faturas', onPress: onViewInvoices },
        { text: 'Fechar', style: 'cancel' },
      ]
    );
  };

  return (
    <View style={styles.outer}>
      <View style={styles.card}>
        <SuspendedIllustration accent={accent} />

        <Text style={styles.title}>Acesso suspenso por pendência</Text>

        <Text style={styles.subtitle}>
          {info.message && info.message !== 'billing_blocked'
            ? info.message
            : 'Seu rastreamento está pausado por fatura em aberto. Regularize para voltar a acompanhar seus veículos.'}
        </Text>

        <TouchableOpacity
          style={[styles.primaryBtn, { backgroundColor: accent }]}
          activeOpacity={0.85}
          onPress={onViewInvoices}
        >
          <ReceiptText size={18} color="#FFFFFF" strokeWidth={2.2} />
          <Text style={styles.primaryBtnText}>Ver faturas</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.secondaryBtn, { borderColor: accent }]}
          activeOpacity={0.8}
          onPress={handleSupport}
        >
          <MessageSquare size={18} color={accent} strokeWidth={2.2} />
          <Text style={[styles.secondaryBtnText, { color: accent }]}>Falar com suporte</Text>
        </TouchableOpacity>

        {onRetry ? (
          <TouchableOpacity style={styles.refreshRow} activeOpacity={0.7} onPress={onRetry}>
            <RefreshCw size={13} color="#6B7280" />
            <Text style={styles.refreshText}>Já paguei, atualizar acesso</Text>
          </TouchableOpacity>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  outer: {
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 110,
    justifyContent: 'center',
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    paddingHorizontal: 22,
    paddingTop: 26,
    paddingBottom: 22,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 16,
    elevation: 4,
    borderWidth: 1,
    borderColor: '#F3F4F6',
  },
  title: {
    marginTop: 12,
    fontSize: 19,
    fontFamily: FONTS.bold,
    color: '#111827',
    textAlign: 'center',
  },
  subtitle: {
    marginTop: 8,
    marginBottom: 22,
    fontSize: 14,
    lineHeight: 20,
    fontFamily: FONTS.regular,
    color: '#6B7280',
    textAlign: 'center',
  },
  primaryBtn: {
    width: '100%',
    height: 48,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontFamily: FONTS.bold,
  },
  secondaryBtn: {
    marginTop: 10,
    width: '100%',
    height: 48,
    borderRadius: 12,
    borderWidth: 1.5,
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  secondaryBtnText: {
    fontSize: 15,
    fontFamily: FONTS.semiBold,
  },
  refreshRow: {
    marginTop: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 4,
  },
  refreshText: {
    fontSize: 12.5,
    fontFamily: FONTS.medium,
    color: '#6B7280',
  },
});
