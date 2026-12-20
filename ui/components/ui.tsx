import React, { useMemo } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Palette, MIN_TOUCH, radius } from '../theme/theme';
import { useTheme } from '../theme/ThemeContext';
import { Vehicle, VehicleStatus } from '../types';
import { getVehicleTopSprite } from '../../contexts/VehicleIconContext';

export function Card({ children, style }: { children: React.ReactNode; style?: any }) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  return <View style={[styles.card, style]}>{children}</View>;
}

export function StatusPill({ status, offline }: { status: VehicleStatus; offline?: boolean }) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const map = offline
    ? { label: 'Sem sinal', bg: colors.graySoft, fg: colors.muted }
    : {
        andando: { label: 'Andando', bg: colors.greenSoft, fg: colors.green },
        parado: { label: 'Parado', bg: colors.amberSoft, fg: colors.amber },
        desligado: { label: 'Desligado', bg: colors.graySoft, fg: colors.muted },
      }[status];
  return (
    <View style={[styles.pill, { backgroundColor: map.bg }]}>
      <View style={[styles.dot, { backgroundColor: map.fg }]} />
      <Text style={[styles.pillText, { color: map.fg }]}>{map.label}</Text>
    </View>
  );
}

export function PrimaryButton({
  label,
  onPress,
  icon,
  disabled,
  loading,
}: {
  label: string;
  onPress: () => void;
  icon?: string;
  disabled?: boolean;
  loading?: boolean;
}) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const isDisabled = Boolean(disabled || loading);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: isDisabled, busy: Boolean(loading) }}
      disabled={isDisabled}
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => [
        styles.primaryBtn,
        isDisabled && styles.disabled,
        pressed && !isDisabled && styles.pressed,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={colors.onPrimary} />
      ) : (
        <>
          {icon ? <Ionicons name={icon as never} size={20} color={colors.onPrimary} /> : null}
          <Text style={styles.primaryBtnText}>{label}</Text>
        </>
      )}
    </Pressable>
  );
}

export function GhostButton({
  label,
  onPress,
  icon,
  disabled,
  loading,
}: {
  label: string;
  onPress: () => void;
  icon?: string;
  disabled?: boolean;
  loading?: boolean;
}) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const isDisabled = Boolean(disabled || loading);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: isDisabled, busy: Boolean(loading) }}
      disabled={isDisabled}
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => [
        styles.ghostBtn,
        isDisabled && styles.disabled,
        pressed && !isDisabled && styles.pressed,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={colors.primary} />
      ) : (
        <>
          {icon ? <Ionicons name={icon as never} size={20} color={colors.primary} /> : null}
          <Text style={styles.ghostBtnText}>{label}</Text>
        </>
      )}
    </Pressable>
  );
}

export function IconButton({
  icon,
  label,
  onPress,
  badge,
}: {
  icon: string;
  label: string;
  onPress: () => void;
  badge?: boolean;
}) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={10}
      style={({ pressed }) => [styles.iconBtn, pressed && styles.pressed]}
    >
      <Ionicons name={icon as never} size={22} color={colors.text} />
      {badge ? <View pointerEvents="none" style={styles.badge} /> : null}
    </Pressable>
  );
}

export function ErrorBanner({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  return (
    <View style={styles.errorBox}>
      <Ionicons name="cloud-offline-outline" size={22} color={colors.primary} />
      <Text style={styles.errorText}>{message}</Text>
      {onRetry ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Tentar novamente"
          onPress={onRetry}
          hitSlop={6}
          style={({ pressed }) => [styles.retryBtn, pressed && styles.pressed]}
        >
          <Text style={styles.retryText}>Tentar novamente</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function VehicleRow({ vehicle, onPress }: { vehicle: Vehicle; onPress: () => void }) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const photoUrl = vehicle.raw.image_url;
  const hasRealPhoto = Boolean(photoUrl && /^https?:\/\//i.test(photoUrl));
  const sprite = getVehicleTopSprite(vehicle.mapIcon);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${vehicle.model}, ${vehicle.plate}`}
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => [styles.vehicleRow, pressed && styles.pressed]}
    >
      <View style={styles.vehicleIcon}>
        {hasRealPhoto ? (
          <Image
            source={{ uri: photoUrl }}
            style={styles.vehiclePhoto}
            resizeMode="cover"
          />
        ) : (
          <Image
            source={sprite}
            style={styles.vehicleSprite}
            resizeMode="contain"
          />
        )}
      </View>
      <View style={styles.vehicleInfo}>
        <View style={styles.rowBetween}>
          <Text style={styles.vehicleModel}>{vehicle.model}</Text>
          <StatusPill status={vehicle.status} offline={vehicle.offline} />
        </View>
        <Text style={styles.muted}>
          {vehicle.plate}   {vehicle.type}
          {vehicle.blocked ? '   · Bloqueado' : ''}
        </Text>
        <Text style={styles.muted} numberOfLines={2}>
          <Ionicons name="location" size={13} color={colors.primary} />{' '}
          {vehicle.address || 'Endereço não disponível'}
        </Text>
        <Text style={styles.muted}>
          {vehicle.speedKmh} km/h   {vehicle.updatedAgo}
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={20} color={colors.muted} />
    </Pressable>
  );
}

export function ScreenHeader({
  title,
  subtitle,
  onBack,
  right,
}: {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  right?: React.ReactNode;
}) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  return (
    <View style={styles.header}>
      {onBack ? <IconButton icon="chevron-back" label="Voltar" onPress={onBack} /> : null}
      <View style={{ flex: 1 }}>
        <Text style={styles.headerTitle}>{title}</Text>
        {subtitle ? <Text style={styles.muted}>{subtitle}</Text> : null}
      </View>
      {right}
    </View>
  );
}

function createStyles(colors: Palette) {
  return StyleSheet.create({
    card: {
      backgroundColor: colors.card,
      borderRadius: radius.card,
      padding: 16,
      borderWidth: 1,
      borderColor: colors.border,
      shadowColor: colors.shadow,
      shadowOpacity: 0.06,
      shadowRadius: 10,
      shadowOffset: { width: 0, height: 4 },
      elevation: 2,
    },
    pill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      borderRadius: radius.chip,
      paddingHorizontal: 10,
      paddingVertical: 5,
    },
    dot: { width: 8, height: 8, borderRadius: 4 },
    pillText: { fontWeight: '700', fontSize: 13 },
    primaryBtn: {
      minHeight: MIN_TOUCH + 6,
      borderRadius: radius.button,
      backgroundColor: colors.primary,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      paddingHorizontal: 18,
      paddingVertical: 12,
    },
    primaryBtnText: { color: colors.onPrimary, fontWeight: '800', fontSize: 16, textAlign: 'center' },
    ghostBtn: {
      minHeight: MIN_TOUCH,
      borderRadius: radius.button,
      backgroundColor: colors.card,
      borderWidth: 1,
      borderColor: colors.border,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      paddingHorizontal: 14,
      paddingVertical: 10,
    },
    ghostBtnText: { color: colors.primary, fontWeight: '700', fontSize: 15, textAlign: 'center' },
    iconBtn: {
      width: MIN_TOUCH,
      height: MIN_TOUCH,
      borderRadius: 24,
      backgroundColor: colors.card,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    badge: {
      position: 'absolute',
      top: 10,
      right: 11,
      width: 9,
      height: 9,
      borderRadius: 5,
      backgroundColor: colors.primary,
    },
    pressed: { opacity: 0.75 },
    disabled: { opacity: 0.5 },
    vehicleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      backgroundColor: colors.card,
      borderRadius: radius.card,
      padding: 14,
      borderWidth: 1,
      borderColor: colors.border,
      minHeight: 92,
    },
    vehicleIcon: {
      width: 64,
      height: 64,
      borderRadius: 16,
      backgroundColor: colors.primarySoft,
      alignItems: 'center',
      justifyContent: 'center',
      overflow: 'hidden',
    },
    vehiclePhoto: { width: '100%', height: '100%' },
    vehicleSprite: { width: 46, height: 46 },
    vehicleInfo: { flex: 1, gap: 3 },
    vehicleModel: { fontSize: 16, fontWeight: '800', color: colors.text, flexShrink: 1 },
    rowBetween: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
      flexWrap: 'wrap',
    },
    muted: { color: colors.muted, fontSize: 13.5, lineHeight: 19 },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      paddingHorizontal: 16,
      paddingTop: 10,
      paddingBottom: 8,
    },
    headerTitle: { fontSize: 28, fontWeight: '900', color: colors.text, flexShrink: 1 },
    errorBox: {
      backgroundColor: colors.primarySoft,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 16,
      padding: 14,
      gap: 10,
      alignItems: 'center',
    },
    errorText: {
      color: colors.text,
      fontSize: 14,
      textAlign: 'center',
      lineHeight: 20,
      fontWeight: '600',
    },
    retryBtn: {
      minHeight: MIN_TOUCH,
      paddingHorizontal: 18,
      borderRadius: 12,
      backgroundColor: colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    retryText: { color: colors.onPrimary, fontWeight: '800', fontSize: 14 },
  });
}
