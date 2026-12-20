import React, { useMemo } from 'react';
import {
  Alert,
  Image,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../contexts/AuthContext';
import { Palette, LIST_BOTTOM_PADDING, MIN_TOUCH } from '../theme/theme';
import { useTheme } from '../theme/ThemeContext';
import { ScreenName } from '../types';
import { Card, GhostButton, ScreenHeader } from '../components/ui';

export function ProfileScreen({
  navigate,
  onLogout,
}: {
  navigate: (s: ScreenName) => void;
  onLogout: () => void;
}) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { user, profile, brand, rentalsEnabled } = useAuth();

  const items: { icon: string; title: string; desc: string; screen?: ScreenName }[] = [
    { icon: 'notifications', title: 'Alertas', desc: 'Histórico de eventos', screen: 'alertas' },
    { icon: 'options', title: 'Ajustes', desc: 'Notificações e preferências', screen: 'ajustes' },
    { icon: 'construct', title: 'Manutenção', desc: 'Óleo, correia, relação e revisões', screen: 'manutencao' },
    ...(rentalsEnabled
      ? [
          {
            icon: 'key',
            title: 'Locações',
            desc: 'Veículos locados e devoluções',
            screen: 'locacoes' as ScreenName,
          },
        ]
      : []),
    { icon: 'receipt', title: 'Fatura', desc: 'Plano e pagamentos', screen: 'fatura' },
    { icon: 'headset', title: 'Suporte', desc: 'Falar com a empresa' },
  ];

  const handleSupport = () => {
    const digits = (brand?.support_phone ?? '').replace(/\D/g, '');
    if (digits.length >= 10) {
      const full = digits.startsWith('55') ? digits : `55${digits}`;
      const msg = encodeURIComponent('Olá! Preciso de suporte no aplicativo.');
      void Linking.openURL(`https://wa.me/${full}?text=${msg}`).catch(() => {});
      return;
    }
    if (brand?.support_email) {
      void Linking.openURL(`mailto:${brand.support_email}`).catch(() => {});
      return;
    }
    Alert.alert(
      'Suporte',
      `Entre em contato com a central ${brand?.name || 'da sua empresa'}.`
    );
  };

  const userName = profile?.nickname || profile?.user_name || user?.email || 'Cliente';
  const companyLabel = brand?.name || 'Sua central';
  const showLiraDefaultLogo = !brand?.is_reseller && !brand?.logo_url;
  const hasCustomLogo = Boolean(brand?.logo_url && /^https?:\/\//i.test(brand.logo_url));

  return (
    <View style={{ flex: 1 }}>
      <ScreenHeader title="Perfil" subtitle="Sua conta" />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Card style={styles.profileCard}>
          {hasCustomLogo ? (
            <Image
              source={{ uri: brand!.logo_url! }}
              style={styles.logo}
              resizeMode="contain"
              accessibilityLabel={companyLabel}
            />
          ) : showLiraDefaultLogo ? (
            <Image
              source={require('../../assets/logo-lira-tracker.png')}
              style={styles.logo}
              resizeMode="contain"
              accessibilityLabel={companyLabel}
            />
          ) : (
            <View style={styles.brandBadge}>
              <Ionicons name="business" size={30} color={colors.primary} />
              <Text style={styles.brandBadgeText}>{companyLabel}</Text>
            </View>
          )}
          <Text style={styles.name}>{userName}</Text>
          <Text style={styles.muted}>
            {companyLabel}
            {profile?.email || user?.email ? ` · ${profile?.email || user?.email}` : ''}
          </Text>
        </Card>

        <Card style={{ paddingVertical: 6 }}>
          {items.map((item, index) => (
            <View key={item.title}>
              {index > 0 ? <View pointerEvents="none" style={styles.divider} /> : null}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={item.title}
                hitSlop={4}
                onPress={() => (item.screen ? navigate(item.screen) : handleSupport())}
                style={({ pressed }) => [styles.row, pressed && styles.pressed]}
              >
                <View style={styles.iconBox}>
                  <Ionicons name={item.icon as never} size={22} color={colors.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.itemTitle}>{item.title}</Text>
                  <Text style={styles.muted}>{item.desc}</Text>
                </View>
                <Ionicons name="chevron-forward" size={20} color={colors.muted} />
              </Pressable>
            </View>
          ))}
        </Card>

        <GhostButton label="Sair" icon="log-out" onPress={onLogout} />
      </ScrollView>
    </View>
  );
}

function createStyles(colors: Palette) {
  return StyleSheet.create({
    content: { padding: 16, paddingTop: 6, paddingBottom: LIST_BOTTOM_PADDING, gap: 16 },
    profileCard: { alignItems: 'center', gap: 6, paddingVertical: 22 },
    logo: { width: '72%', height: 76 },
    brandBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingHorizontal: 18,
      paddingVertical: 12,
      borderRadius: 16,
      backgroundColor: colors.primarySoft,
      marginBottom: 6,
    },
    brandBadgeText: { fontSize: 18, fontWeight: '900', color: colors.text },
    name: { fontSize: 21, fontWeight: '900', color: colors.text, textAlign: 'center' },
    muted: { color: colors.muted, fontSize: 13.5, lineHeight: 19, textAlign: 'center' },
    divider: { height: 1, backgroundColor: colors.border, marginLeft: 64 },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      minHeight: MIN_TOUCH + 18,
      paddingVertical: 8,
    },
    iconBox: {
      width: 48,
      height: 48,
      borderRadius: 15,
      backgroundColor: colors.primarySoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    itemTitle: { fontWeight: '800', color: colors.text, fontSize: 15.5 },
    pressed: { opacity: 0.75 },
  });
}
