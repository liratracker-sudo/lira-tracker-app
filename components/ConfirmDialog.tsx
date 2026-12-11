import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  ActivityIndicator,
  Animated,
  Dimensions,
  Platform,
} from 'react-native';
import { BlurView } from 'expo-blur';
import * as Haptics from 'expo-haptics';
import {
  Lock,
  Unlock,
  Anchor,
  LogOut,
  Trash2,
  Check,
  AlertCircle,
} from 'lucide-react-native';
import { COLORS, FONTS } from '../constants/theme';

export type ConfirmDialogType =
  | 'bloquear'
  | 'desbloquear'
  | 'âncora'
  | 'sair'
  | 'apagar'
  | 'sucesso'
  | 'aviso'
  | 'erro';

export interface ConfirmDialogProps {
  visible: boolean;
  type?: ConfirmDialogType;
  title: string;
  description: string;
  cancelText?: string;
  confirmText?: string;
  loading?: boolean;
  success?: boolean;
  successMessage?: string;
  singleButton?: boolean;
  onConfirm?: () => void | Promise<void>;
  onCancel: () => void;
}

export function ConfirmDialog({
  visible,
  type = 'bloquear',
  title,
  description,
  cancelText = 'Cancelar',
  confirmText,
  loading: externalLoading,
  success: externalSuccess,
  successMessage,
  singleButton = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const [internalLoading, setInternalLoading] = useState(false);
  const [internalSuccess, setInternalSuccess] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const anim = useRef(new Animated.Value(0)).current;

  const isActuallyLoading = externalLoading ?? internalLoading;
  const isActuallySuccess = externalSuccess ?? internalSuccess;

  useEffect(() => {
    if (visible) {
      setInternalLoading(false);
      setInternalSuccess(false);
      setErrorMessage(null);

      try {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      } catch {}

      Animated.timing(anim, {
        toValue: 1,
        duration: 200,
        useNativeDriver: true,
      }).start();
    } else {
      Animated.timing(anim, {
        toValue: 0,
        duration: 150,
        useNativeDriver: true,
      }).start();
    }
  }, [visible]);

  const handleConfirmPress = async () => {
    if (isActuallyLoading || isActuallySuccess) return;

    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } catch {}

    if (!onConfirm) {
      onCancel();
      return;
    }

    try {
      setInternalLoading(true);
      setErrorMessage(null);
      await Promise.resolve(onConfirm());
      setInternalLoading(false);
      setInternalSuccess(true);

      try {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      } catch {}

      // Fecha suavemente após 1.4s se estiver em sucesso automático
      setTimeout(() => {
        onCancel();
      }, 1400);
    } catch (err: any) {
      setInternalLoading(false);
      setErrorMessage(err.message || 'Falha ao executar operação.');
    }
  };

  if (!visible) return null;

  // ─── Configurações visuais por tipo ─────────────────────────────────
  let iconComponent = <Lock size={36} color="#DC2626" />;
  let circleBg = '#FEE2E2';
  let confirmBg = '#DC2626';
  let confirmTextColor = '#FFFFFF';
  let defaultConfirmLabel = 'Confirmar';

  if (isActuallySuccess) {
    iconComponent = <Check size={36} color="#16A34A" strokeWidth={2.6} />;
    circleBg = '#DCFCE7';
    confirmBg = '#16A34A';
    confirmTextColor = '#FFFFFF';
    defaultConfirmLabel = 'OK';
  } else if (errorMessage) {
    iconComponent = <AlertCircle size={36} color="#DC2626" />;
    circleBg = '#FEE2E2';
    confirmBg = '#DC2626';
    confirmTextColor = '#FFFFFF';
    defaultConfirmLabel = 'OK';
  } else {
    switch (type) {
      case 'bloquear':
        iconComponent = <Lock size={36} color="#DC2626" />;
        circleBg = '#FEE2E2';
        confirmBg = '#DC2626';
        confirmTextColor = '#FFFFFF';
        defaultConfirmLabel = 'Bloquear';
        break;
      case 'desbloquear':
        iconComponent = <Unlock size={36} color="#16A34A" />;
        circleBg = '#DCFCE7';
        confirmBg = '#16A34A';
        confirmTextColor = '#FFFFFF';
        defaultConfirmLabel = 'Desbloquear';
        break;
      case 'âncora':
        iconComponent = <Anchor size={36} color={COLORS.primary} />;
        circleBg = COLORS.primaryLight;
        confirmBg = COLORS.primary;
        confirmTextColor = COLORS.onPrimary;
        defaultConfirmLabel = 'Ligar âncora';
        break;
      case 'sair':
        iconComponent = <LogOut size={36} color="#6B7280" />;
        circleBg = '#F3F4F6';
        confirmBg = COLORS.primary;
        confirmTextColor = COLORS.onPrimary;
        defaultConfirmLabel = 'Sair';
        break;
      case 'apagar':
        iconComponent = <Trash2 size={36} color="#DC2626" />;
        circleBg = '#FEE2E2';
        confirmBg = '#DC2626';
        confirmTextColor = '#FFFFFF';
        defaultConfirmLabel = 'Apagar';
        break;
      case 'sucesso':
        iconComponent = <Check size={36} color="#16A34A" strokeWidth={2.6} />;
        circleBg = '#DCFCE7';
        confirmBg = '#16A34A';
        confirmTextColor = '#FFFFFF';
        defaultConfirmLabel = 'OK';
        break;
      case 'aviso':
      case 'erro':
        iconComponent = <AlertCircle size={36} color="#DC2626" />;
        circleBg = '#FEE2E2';
        confirmBg = '#DC2626';
        confirmTextColor = '#FFFFFF';
        defaultConfirmLabel = 'OK';
        break;
    }
  }

  const finalTitle = isActuallySuccess
    ? 'Sucesso!'
    : errorMessage
    ? 'Ops, ocorreu um erro'
    : title;

  const finalDescription = isActuallySuccess
    ? successMessage || 'Operação realizada com sucesso.'
    : errorMessage || description;

  const finalConfirmLabel = errorMessage
    ? 'OK'
    : isActuallySuccess
    ? 'OK'
    : confirmText || defaultConfirmLabel;

  const scale = anim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.9, 1],
  });

  const translateY = anim.interpolate({
    inputRange: [0, 1],
    outputRange: [20, 0],
  });

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      onRequestClose={onCancel}
    >
      <View style={styles.overlay}>
        {/* Desfoque com expo-blur intensity 20 sobre fundo preto 60% */}
        <BlurView
          intensity={20}
          tint="dark"
          style={StyleSheet.absoluteFill}
        />
        <View style={styles.darkDim} />

        {/* Cartão animado */}
        <Animated.View
          style={[
            styles.card,
            {
              opacity: anim,
              transform: [{ scale }, { translateY }],
            },
          ]}
        >
          {/* Círculo 72x72 com ícone grande */}
          <View style={[styles.circle, { backgroundColor: circleBg }]}>
            {iconComponent}
          </View>

          {/* Título negrito 20 */}
          <Text style={styles.title}>{finalTitle}</Text>

          {/* Texto cinza 15 centralizado */}
          <Text style={styles.description}>{finalDescription}</Text>

          {/* Botões */}
          {isActuallySuccess || errorMessage || singleButton ? (
            <TouchableOpacity
              style={[styles.singleBtn, { backgroundColor: confirmBg }]}
              activeOpacity={0.85}
              onPress={onCancel}
            >
              <Text style={[styles.btnText, { color: confirmTextColor }]}>
                {finalConfirmLabel}
              </Text>
            </TouchableOpacity>
          ) : (
            <View style={styles.buttonsRow}>
              <TouchableOpacity
                style={styles.cancelBtn}
                activeOpacity={0.8}
                onPress={onCancel}
                disabled={isActuallyLoading}
              >
                <Text style={styles.cancelBtnText}>{cancelText}</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.confirmBtn,
                  { backgroundColor: confirmBg },
                  isActuallyLoading && { opacity: 0.8 },
                ]}
                activeOpacity={0.85}
                onPress={handleConfirmPress}
                disabled={isActuallyLoading}
              >
                {isActuallyLoading ? (
                  <ActivityIndicator size="small" color={confirmTextColor} />
                ) : (
                  <Text style={[styles.btnText, { color: confirmTextColor }]}>
                    {finalConfirmLabel}
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          )}
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.6)',
  },
  darkDim: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.3)',
  },
  card: {
    width: '88%',
    maxWidth: 360,
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 24,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.25,
    shadowRadius: 20,
    elevation: 10,
    zIndex: 100,
  },
  circle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  title: {
    fontFamily: FONTS.bold,
    fontSize: 20,
    color: COLORS.black,
    textAlign: 'center',
    marginBottom: 8,
  },
  description: {
    fontFamily: FONTS.regular,
    fontSize: 15,
    color: '#6B7280',
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 24,
  },
  buttonsRow: {
    flexDirection: 'row',
    gap: 12,
    width: '100%',
  },
  cancelBtn: {
    flex: 1,
    height: 52,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#E5E7EB',
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  cancelBtnText: {
    fontFamily: FONTS.semiBold,
    fontSize: 15,
    color: '#374151',
  },
  confirmBtn: {
    flex: 1,
    height: 52,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  singleBtn: {
    width: '100%',
    height: 52,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  btnText: {
    fontFamily: FONTS.bold,
    fontSize: 15,
  },
});
