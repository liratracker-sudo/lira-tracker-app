import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { CameraView, type CameraType, type FlashMode } from 'expo-camera';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  AlertCircle,
  Check,
  RotateCcw,
  SwitchCamera,
  X,
  Zap,
  ZapOff,
} from 'lucide-react-native';
import { COLORS, FONTS } from '../constants/theme';

export interface CapturedCameraAsset {
  uri: string;
  mimeType: string;
  fileName: string;
}

interface InAppCameraModalProps {
  visible: boolean;
  onClose: () => void;
  onCaptured: (asset: CapturedCameraAsset) => void;
  onFallbackExternalCamera?: () => void;
}

/**
 * Full-screen in-app camera modal built on expo-camera so Android never drops
 * external ACTION_IMAGE_CAPTURE intents or ActivityResult transitions.
 */
export function InAppCameraModal({
  visible,
  onClose,
  onCaptured,
  onFallbackExternalCamera,
}: InAppCameraModalProps) {
  const insets = useSafeAreaInsets();
  const cameraRef = useRef<CameraView>(null);

  const [facing, setFacing] = useState<CameraType>('back');
  const [flash, setFlash] = useState<FlashMode>('off');
  const [cameraReady, setCameraReady] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const [capturedUri, setCapturedUri] = useState<string | null>(null);
  const [mountError, setMountError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) {
      setCameraReady(false);
      setCapturing(false);
      setCapturedUri(null);
      setMountError(null);
    }
  }, [visible]);

  const cycleFlash = () => {
    setFlash((prev) => (prev === 'off' ? 'on' : prev === 'on' ? 'auto' : 'off'));
  };

  const toggleFacing = () => {
    setFacing((prev) => (prev === 'back' ? 'front' : 'back'));
  };

  const handleCapture = async () => {
    if (!cameraRef.current || capturing || !cameraReady) return;
    setCapturing(true);
    setMountError(null);
    try {
      const photo = await cameraRef.current.takePictureAsync({
        quality: 0.85,
        exif: false,
      });
      if (photo?.uri) {
        setCapturedUri(photo.uri);
      } else {
        setMountError('Não foi possível capturar a imagem. Tente novamente.');
      }
    } catch (err: any) {
      setMountError(err?.message || 'Erro ao capturar foto.');
    } finally {
      setCapturing(false);
    }
  };

  const handleConfirmPhoto = () => {
    if (!capturedUri) return;
    onCaptured({
      uri: capturedUri,
      mimeType: 'image/jpeg',
      fileName: `camera-${Date.now()}.jpg`,
    });
  };

  if (!visible) return null;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.root}>
        {capturedUri ? (
          <>
            <Image
              source={{ uri: capturedUri }}
              style={StyleSheet.absoluteFillObject}
              resizeMode="contain"
            />

            <View style={[styles.topBar, { paddingTop: Math.max(insets.top, 16) + 8 }]}>
              <TouchableOpacity
                style={styles.iconBtn}
                onPress={onClose}
                activeOpacity={0.8}
              >
                <X size={22} color="#FFFFFF" />
              </TouchableOpacity>
              <View style={styles.badge}>
                <Text style={styles.badgeText}>Pré-visualização</Text>
              </View>
              <View style={{ width: 42 }} />
            </View>

            <View
              style={[
                styles.previewBottomBar,
                { paddingBottom: Math.max(insets.bottom, 16) + 16 },
              ]}
            >
              <TouchableOpacity
                style={styles.retakeBtn}
                onPress={() => setCapturedUri(null)}
                activeOpacity={0.85}
              >
                <RotateCcw size={18} color="#FFFFFF" />
                <Text style={styles.retakeBtnText}>Tirar outra</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.confirmBtn}
                onPress={handleConfirmPhoto}
                activeOpacity={0.85}
              >
                <Check size={18} color={COLORS.onPrimary} strokeWidth={2.5} />
                <Text style={styles.confirmBtnText}>Usar foto</Text>
              </TouchableOpacity>
            </View>
          </>
        ) : (
          <>
            <CameraView
              ref={cameraRef}
              style={StyleSheet.absoluteFillObject}
              facing={facing}
              flash={flash}
              mode="picture"
              onCameraReady={() => setCameraReady(true)}
              onMountError={(e) => {
                setMountError(e?.message || 'Não foi possível iniciar a câmera.');
              }}
            />

            {/* Top controls */}
            <View style={[styles.topBar, { paddingTop: Math.max(insets.top, 16) + 8 }]}>
              <TouchableOpacity
                style={styles.iconBtn}
                onPress={onClose}
                activeOpacity={0.8}
              >
                <X size={22} color="#FFFFFF" />
              </TouchableOpacity>

              <View style={styles.topRightControls}>
                <TouchableOpacity
                  style={styles.iconBtn}
                  onPress={cycleFlash}
                  activeOpacity={0.8}
                >
                  {flash === 'off' ? (
                    <ZapOff size={20} color="#FFFFFF" />
                  ) : (
                    <Zap
                      size={20}
                      color={flash === 'on' ? '#FACC15' : '#60A5FA'}
                    />
                  )}
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.iconBtn}
                  onPress={toggleFacing}
                  activeOpacity={0.8}
                >
                  <SwitchCamera size={20} color="#FFFFFF" />
                </TouchableOpacity>
              </View>
            </View>

            {/* Center framing guide */}
            <View style={styles.guideOverlay} pointerEvents="none">
              <View style={styles.guideFrame} />
              <Text style={styles.guideText}>Enquadre o veículo</Text>
            </View>

            {mountError && (
              <View style={styles.errorBanner}>
                <AlertCircle size={18} color="#FCA5A5" />
                <Text style={styles.errorBannerText}>{mountError}</Text>
                {onFallbackExternalCamera && (
                  <TouchableOpacity
                    style={styles.fallbackBtn}
                    onPress={onFallbackExternalCamera}
                    activeOpacity={0.85}
                  >
                    <Text style={styles.fallbackBtnText}>Câmera do aparelho</Text>
                  </TouchableOpacity>
                )}
              </View>
            )}

            {/* Bottom shutter bar */}
            <View
              style={[
                styles.bottomBar,
                { paddingBottom: Math.max(insets.bottom, 16) + 20 },
              ]}
            >
              <TouchableOpacity
                style={[
                  styles.shutterOuter,
                  (!cameraReady || capturing) && { opacity: 0.6 },
                ]}
                onPress={handleCapture}
                disabled={!cameraReady || capturing}
                activeOpacity={0.8}
              >
                <View style={styles.shutterInner}>
                  {capturing && (
                    <ActivityIndicator size="small" color={COLORS.onPrimary} />
                  )}
                </View>
              </TouchableOpacity>
              <Text style={styles.shutterHint}>
                {cameraReady ? 'Toque para fotografar' : 'Iniciando câmera...'}
              </Text>
            </View>
          </>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#000000',
  },
  topBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    zIndex: 10,
  },
  topRightControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  iconBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: 'rgba(0,0,0,0.52)',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
  },
  badge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: 'rgba(0,0,0,0.58)',
  },
  badgeText: {
    fontFamily: FONTS.semiBold,
    fontSize: 13,
    color: '#FFFFFF',
  },
  guideOverlay: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  guideFrame: {
    width: '100%',
    aspectRatio: 4 / 3,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.45)',
    backgroundColor: 'transparent',
  },
  guideText: {
    marginTop: 12,
    fontFamily: FONTS.medium,
    fontSize: 13,
    color: 'rgba(255,255,255,0.85)',
    backgroundColor: 'rgba(0,0,0,0.45)',
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 10,
    overflow: 'hidden',
  },
  errorBanner: {
    position: 'absolute',
    bottom: 140,
    left: 20,
    right: 20,
    backgroundColor: 'rgba(127, 29, 29, 0.92)',
    borderRadius: 14,
    padding: 12,
    alignItems: 'center',
    gap: 8,
    zIndex: 12,
  },
  errorBannerText: {
    fontFamily: FONTS.medium,
    fontSize: 13,
    color: '#FEE2E2',
    textAlign: 'center',
  },
  fallbackBtn: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
  },
  fallbackBtnText: {
    fontFamily: FONTS.bold,
    fontSize: 12.5,
    color: '#111827',
  },
  bottomBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    alignItems: 'center',
    gap: 10,
    paddingTop: 18,
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  shutterOuter: {
    width: 76,
    height: 76,
    borderRadius: 38,
    borderWidth: 4,
    borderColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 4,
  },
  shutterInner: {
    width: '100%',
    height: '100%',
    borderRadius: 34,
    backgroundColor: COLORS.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  shutterHint: {
    fontFamily: FONTS.medium,
    fontSize: 12.5,
    color: 'rgba(255,255,255,0.85)',
  },
  previewBottomBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    gap: 12,
    paddingHorizontal: 20,
    paddingTop: 18,
    backgroundColor: 'rgba(0,0,0,0.65)',
  },
  retakeBtn: {
    flex: 1,
    height: 50,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
  },
  retakeBtnText: {
    fontFamily: FONTS.semiBold,
    fontSize: 14.5,
    color: '#FFFFFF',
  },
  confirmBtn: {
    flex: 1.2,
    height: 50,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.primary,
  },
  confirmBtnText: {
    fontFamily: FONTS.bold,
    fontSize: 14.5,
    color: COLORS.onPrimary,
  },
});
