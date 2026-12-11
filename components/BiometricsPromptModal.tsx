import React from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Pressable,
  ActivityIndicator,
} from 'react-native';
import { Fingerprint } from 'lucide-react-native';
import { COLORS, FONTS } from '../constants/theme';
import { useAuth } from '../contexts/AuthContext';

export const BiometricsPromptModal: React.FC = () => {
  const {
    showBiometricPromptModal,
    enableBiometrics,
    dismissBiometricsPrompt,
  } = useAuth();

  const [activating, setActivating] = React.useState(false);

  if (!showBiometricPromptModal) return null;

  const handleActivate = async () => {
    setActivating(true);
    try {
      await enableBiometrics();
    } finally {
      setActivating(false);
    }
  };

  return (
    <Modal
      transparent
      animationType="fade"
      presentationStyle="overFullScreen"
      visible={showBiometricPromptModal}
      statusBarTranslucent
      onRequestClose={dismissBiometricsPrompt}
    >
      <Pressable style={styles.backdrop} onPress={dismissBiometricsPrompt}>
        <Pressable style={styles.card} onPress={(e) => e.stopPropagation()}>
          {/* Círculo vermelho com ícone de digital */}
          <View style={styles.iconCircle}>
            <Fingerprint size={44} color={COLORS.onPrimary} strokeWidth={2} />
          </View>

          <Text style={styles.title}>Ativar entrada por biometria?</Text>
          <Text style={styles.subtitle}>
            Entre no app com sua digital ou rosto,{'\n'}sem digitar a senha.
          </Text>

          {/* Botão Ativar */}
          <TouchableOpacity
            style={styles.primaryBtn}
            activeOpacity={0.85}
            onPress={handleActivate}
            disabled={activating}
          >
            {activating ? (
              <ActivityIndicator color={COLORS.onPrimary} size="small" />
            ) : (
              <Text style={styles.primaryBtnText}>Ativar</Text>
            )}
          </TouchableOpacity>

          {/* Link "Agora não" */}
          <TouchableOpacity
            style={styles.secondaryBtn}
            activeOpacity={0.7}
            onPress={dismissBiometricsPrompt}
            disabled={activating}
          >
            <Text style={styles.secondaryBtnText}>Agora não</Text>
          </TouchableOpacity>
        </Pressable>
      </Pressable>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 28,
  },
  card: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    paddingTop: 32,
    paddingBottom: 24,
    paddingHorizontal: 24,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 16 },
    shadowOpacity: 0.3,
    shadowRadius: 28,
    elevation: 14,
  },
  iconCircle: {
    width: 86,
    height: 86,
    borderRadius: 43,
    backgroundColor: COLORS.primary,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 22,
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.4,
    shadowRadius: 14,
    elevation: 8,
  },
  title: {
    fontFamily: FONTS.bold,
    fontSize: 20,
    color: COLORS.black,
    textAlign: 'center',
    marginBottom: 10,
    lineHeight: 28,
  },
  subtitle: {
    fontFamily: FONTS.regular,
    fontSize: 14,
    lineHeight: 21,
    color: '#6B7280',
    textAlign: 'center',
    marginBottom: 26,
  },
  primaryBtn: {
    width: '100%',
    height: 54,
    backgroundColor: COLORS.primary,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  primaryBtnText: {
    fontFamily: FONTS.bold,
    fontSize: 16,
    color: COLORS.onPrimary,
  },
  secondaryBtn: {
    height: 42,
    justifyContent: 'center',
    alignItems: 'center',
  },
  secondaryBtnText: {
    fontFamily: FONTS.semiBold,
    fontSize: 15,
    color: '#6B7280',
  },
});
