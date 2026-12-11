import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  ActivityIndicator,
  Animated,
  ScrollView,
} from 'react-native';
import { BlurView } from 'expo-blur';
import * as Haptics from 'expo-haptics';
import {
  Anchor,
  Check,
  ShieldAlert,
  X,
} from 'lucide-react-native';
import { COLORS } from '../constants/theme';

export interface AnchorModalProps {
  visible: boolean;
  onClose: () => void;
  vehiclePlate: string;
  vehicleModel?: string | null;
  isActive: boolean;
  currentRadius: number;
  loading: boolean;
  onActivate: (radius: number) => Promise<void>;
  onDeactivate: () => Promise<void>;
}

export const ANCHOR_RADII_OPTIONS = [
  { value: 50, label: '50 m', desc: 'Garagem ou vaga' },
  { value: 100, label: '100 m', desc: 'Rua residencial' },
  { value: 200, label: '200 m', desc: 'Bairro ou quadra' },
  { value: 500, label: '500 m', desc: 'Perímetro local' },
  { value: 2000, label: '2 km', desc: 'Região próxima' },
  { value: 4000, label: '4 km', desc: 'Zona urbana' },
  { value: 6000, label: '6 km', desc: 'Área ampla' },
];

/** Formata raio de âncora em metros ou quilômetros (ex: "500 m", "2 km"). */
export function formatAnchorRadius(meters: number): string {
  if (meters >= 1000) {
    const km = meters / 1000;
    return `${Number.isInteger(km) ? km : km.toFixed(1)} km`;
  }
  return `${meters} m`;
}

export function AnchorModal({
  visible,
  onClose,
  vehiclePlate,
  vehicleModel,
  isActive,
  currentRadius = 50,
  loading,
  onActivate,
  onDeactivate,
}: AnchorModalProps) {
  const [selectedRadius, setSelectedRadius] = useState<number>(currentRadius || 50);
  const anim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      setSelectedRadius(currentRadius || 50);
      try {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      } catch {}

      Animated.spring(anim, {
        toValue: 1,
        tension: 65,
        friction: 9,
        useNativeDriver: true,
      }).start();
    } else {
      Animated.timing(anim, {
        toValue: 0,
        duration: 150,
        useNativeDriver: true,
      }).start();
    }
  }, [visible, currentRadius]);

  const handleSelectRadius = (radius: number) => {
    setSelectedRadius(radius);
    try {
      Haptics.selectionAsync();
    } catch {}
  };

  const handleActivatePress = async () => {
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    } catch {}
    await onActivate(selectedRadius);
  };

  const handleDeactivatePress = async () => {
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    } catch {}
    await onDeactivate();
  };

  if (!visible) return null;

  const scale = anim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.92, 1],
  });

  const translateY = anim.interpolate({
    inputRange: [0, 1],
    outputRange: [30, 0],
  });

  const isRadiusChanged = isActive && selectedRadius !== currentRadius;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <BlurView intensity={25} tint="dark" style={StyleSheet.absoluteFill} />
        <TouchableOpacity
          style={styles.darkDim}
          activeOpacity={1}
          onPress={loading ? undefined : onClose}
        />

        <Animated.View
          style={[
            styles.card,
            {
              opacity: anim,
              transform: [{ scale }, { translateY }],
            },
          ]}
        >
          {/* Botão Fechar */}
          <TouchableOpacity
            style={styles.closeBtn}
            onPress={onClose}
            disabled={loading}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          >
            <X size={20} color="#6B7280" />
          </TouchableOpacity>

          <ScrollView
            style={styles.scrollWrap}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
            bounces={false}
          >
            {/* Ícone de Destaque */}
            <View style={[styles.circle, isActive && styles.circleActive]}>
              <Anchor size={36} color={COLORS.primary} strokeWidth={2.2} />
            </View>

            {/* Título e Subtítulo */}
            <Text style={styles.title}>
              {isActive ? 'Âncora Virtual Ativa' : 'Ativar Âncora Virtual'}
            </Text>
            <Text style={styles.subtitle}>
              {vehiclePlate} {vehicleModel ? `• ${vehicleModel}` : ''}
            </Text>

            {/* Seletor de Raio */}
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Tamanho do Raio de Proteção</Text>
              <Text style={styles.sectionHelper}>
                Selecione a distância permitida do local
              </Text>
            </View>

            <View style={styles.radiiGrid}>
              {ANCHOR_RADII_OPTIONS.map((opt, index) => {
                const isSelected = selectedRadius === opt.value;
                const isLastOdd =
                  ANCHOR_RADII_OPTIONS.length % 2 === 1 &&
                  index === ANCHOR_RADII_OPTIONS.length - 1;
                return (
                  <TouchableOpacity
                    key={opt.value}
                    style={[
                      styles.radiusCard,
                      isLastOdd && styles.radiusCardFull,
                      isSelected && styles.radiusCardSelected,
                    ]}
                    activeOpacity={0.8}
                    onPress={() => handleSelectRadius(opt.value)}
                    disabled={loading}
                  >
                    <View style={styles.radiusHeader}>
                      <Text
                        style={[
                          styles.radiusValue,
                          isSelected && styles.radiusValueSelected,
                        ]}
                      >
                        {opt.label}
                      </Text>
                      {isSelected ? (
                        <View style={styles.checkCircle}>
                          <Check size={12} color="#FFFFFF" strokeWidth={3} />
                        </View>
                      ) : (
                        <View style={styles.radioOutline} />
                      )}
                    </View>
                    <Text
                      style={[
                        styles.radiusDesc,
                        isSelected && styles.radiusDescSelected,
                      ]}
                    >
                      {opt.desc}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Mensagem explicativa de segurança */}
            <View style={styles.infoBanner}>
              <ShieldAlert size={18} color={COLORS.primary} style={{ marginTop: 1 }} />
              <Text style={styles.infoText}>
                Se o veículo sair de{' '}
                <Text style={styles.boldText}>{formatAnchorRadius(selectedRadius)}</Text> desta
                posição, o bloqueio será acionado e você receberá um alerta.
              </Text>
            </View>

            {/* Ações */}
            <View style={styles.actionsContainer}>
              {isActive ? (
                <>
                  {isRadiusChanged && (
                    <TouchableOpacity
                      style={[styles.primaryBtn, loading && { opacity: 0.7 }]}
                      activeOpacity={0.85}
                      onPress={handleActivatePress}
                      disabled={loading}
                    >
                      {loading ? (
                        <ActivityIndicator size="small" color="#FFFFFF" />
                      ) : (
                        <Text style={styles.primaryBtnText}>
                          Atualizar Raio para {formatAnchorRadius(selectedRadius)}
                        </Text>
                      )}
                    </TouchableOpacity>
                  )}

                  <TouchableOpacity
                    style={[styles.deactivateBtn, loading && { opacity: 0.7 }]}
                    activeOpacity={0.85}
                    onPress={handleDeactivatePress}
                    disabled={loading}
                  >
                    {loading && !isRadiusChanged ? (
                      <ActivityIndicator size="small" color={COLORS.primary} />
                    ) : (
                      <Text style={styles.deactivateBtnText}>Desativar Âncora</Text>
                    )}
                  </TouchableOpacity>
                </>
              ) : (
                <TouchableOpacity
                  style={[styles.primaryBtn, loading && { opacity: 0.7 }]}
                  activeOpacity={0.85}
                  onPress={handleActivatePress}
                  disabled={loading}
                >
                  {loading ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Text style={styles.primaryBtnText}>
                      Ativar Âncora ({formatAnchorRadius(selectedRadius)})
                    </Text>
                  )}
                </TouchableOpacity>
              )}
            </View>
          </ScrollView>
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
    backgroundColor: 'rgba(0,0,0,0.65)',
  },
  darkDim: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.3)',
  },
  card: {
    width: '90%',
    maxWidth: 380,
    maxHeight: '88%',
    backgroundColor: '#FFFFFF',
    borderRadius: 28,
    padding: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.3,
    shadowRadius: 24,
    elevation: 12,
    zIndex: 100,
  },
  scrollWrap: {
    width: '100%',
  },
  scrollContent: {
    alignItems: 'center',
  },
  closeBtn: {
    position: 'absolute',
    top: 18,
    right: 18,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F3F4F6',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 10,
  },
  circle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: '#FEE2E2',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 4,
    marginBottom: 12,
  },
  circleActive: {
    backgroundColor: '#FECACA',
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
    color: '#111827',
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 14,
    fontWeight: '500',
    color: '#6B7280',
    marginTop: 2,
    marginBottom: 16,
    textAlign: 'center',
  },
  sectionHeader: {
    width: '100%',
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#374151',
  },
  sectionHelper: {
    fontSize: 12,
    color: '#9CA3AF',
    marginTop: 1,
  },
  radiiGrid: {
    width: '100%',
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 14,
  },
  radiusCard: {
    width: '48%',
    backgroundColor: '#F9FAFB',
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: '#E5E7EB',
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  radiusCardFull: {
    width: '100%',
  },
  radiusCardSelected: {
    backgroundColor: '#FEF2F2',
    borderColor: COLORS.primary,
    shadowColor: '#DC2626',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 6,
    elevation: 2,
  },
  radiusHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 2,
  },
  radiusValue: {
    fontSize: 16,
    fontWeight: '700',
    color: '#1F2937',
  },
  radiusValueSelected: {
    color: '#B91C1C',
  },
  radioOutline: {
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: '#D1D5DB',
  },
  checkCircle: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: COLORS.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  radiusDesc: {
    fontSize: 11,
    color: '#6B7280',
  },
  radiusDescSelected: {
    color: '#991B1B',
    fontWeight: '500',
  },
  infoBanner: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: '#FEF2F2',
    borderRadius: 14,
    padding: 12,
    gap: 10,
    marginBottom: 20,
  },
  infoText: {
    flex: 1,
    fontSize: 12.5,
    lineHeight: 17,
    color: '#991B1B',
  },
  boldText: {
    fontWeight: '700',
    color: '#7F1D1D',
  },
  actionsContainer: {
    width: '100%',
    gap: 10,
  },
  primaryBtn: {
    width: '100%',
    height: 50,
    borderRadius: 16,
    backgroundColor: COLORS.primary,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.12,
    shadowRadius: 6,
    elevation: 3,
  },
  primaryBtnText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  deactivateBtn: {
    width: '100%',
    height: 48,
    borderRadius: 16,
    backgroundColor: '#FEE2E2',
    justifyContent: 'center',
    alignItems: 'center',
  },
  deactivateBtnText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#DC2626',
  },
});
