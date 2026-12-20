
import React from 'react';
import { Alert, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useMemo } from 'react';
import { Palette } from '../theme/theme';
import { useTheme } from '../theme/ThemeContext';
import { LIST_BOTTOM_PADDING, MIN_TOUCH } from '../theme/theme';
import { account } from '../data/mock';
import { ScreenName } from '../data/types';
import { Card, GhostButton, ScreenHeader } from '../components/ui';

export function ProfileScreen({ navigate, onLogout }: { navigate: (s: ScreenName) => void; onLogout: () => void }) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const items: { icon: string; title: string; desc: string; screen?: ScreenName }[] = [
    { icon: 'notifications', title: 'Alertas', desc: 'Histórico de eventos', screen: 'alertas' },
    { icon: 'options', title: 'Ajustes', desc: 'Notificações e preferências', screen: 'ajustes' },
    { icon: 'construct', title: 'Manutenção', desc: 'Óleo, correia, relação e revisões', screen: 'manutencao' },
    ...(account.rentalsEnabled
      ? [{ icon: 'key', title: 'Locações', desc: 'Veículos locados e devoluções', screen: 'locacoes' as ScreenName }]
      : []),
    { icon: 'receipt', title: 'Fatura', desc: 'Plano e pagamentos', screen: 'fatura' },
    { icon: 'headset', title: 'Suporte', desc: 'Falar com a empresa' },
  ];
  return (
    <View style={{ flex: 1 }}>
      <ScreenHeader title="Perfil" subtitle="Sua conta" />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Card style={styles.profileCard}>
          <Image source={require('../../assets/logo-lira-tracker.png')} style={styles.logo} resizeMode="contain"
            accessibilityLabel={account.companyName} />
          <Text style={styles.name}>{account.userName}</Text>
          <Text style={styles.muted}>{account.companyName} • demonstração</Text>
        </Card>
        <Card style={{ paddingVertical: 6 }}>
          {items.map((item, index) => (
            <View key={item.title}>
              {index > 0 ? <View pointerEvents="none" style={styles.divider} /> : null}
              <Pressable accessibilityRole="button" accessibilityLabel={item.title} hitSlop={4}
                onPress={() => item.screen ? navigate(item.screen) : Alert.alert('Suporte', 'Demonstração.')}
                style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
                <View style={styles.iconBox}><Ionicons name={item.icon as never} size={22} color={colors.primary} /></View>
                <View style={{ flex: 1 }}><Text style={styles.itemTitle}>{item.title}</Text><Text style={styles.muted}>{item.desc}</Text></View>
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
  name: { fontSize: 21, fontWeight: '900', color: colors.text },
  muted: { color: colors.muted, fontSize: 13.5, lineHeight: 19 },
  divider: { height: 1, backgroundColor: colors.border, marginLeft: 64 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: MIN_TOUCH + 18, paddingVertical: 8 },
  iconBox: { width: 48, height: 48, borderRadius: 15, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  itemTitle: { fontWeight: '800', color: colors.text, fontSize: 15.5 },
  pressed: { opacity: 0.75 },
  });
}
