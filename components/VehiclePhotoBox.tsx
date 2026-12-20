import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Linking,
  Modal,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Camera as ExpoCamera } from 'expo-camera';
import {
  AlertCircle,
  Camera,
  Car,
  ExternalLink,
  Image as ImageIcon,
  Info,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react-native';
import { COLORS, FONTS } from '../constants/theme';
import { useVehicleIcons, VehicleTypeIcon } from '../contexts/VehicleIconContext';
import { api, type Vehicle, type VehicleMediaResponse } from '../services/api';
import { InAppCameraModal } from './InAppCameraModal';

interface VehiclePhotoBoxProps {
  vehicle: Vehicle;
  token: string | null;
  containerStyle?: StyleProp<ViewStyle>;
  iconSize?: number;
  compact?: boolean;
  onMediaUpdated: (vehicleId: string | number, media: VehicleMediaResponse) => void;
}

type PendingAsset = {
  uri: string;
  mimeType?: string | null;
  fileName?: string | null;
};

let pendingCameraVehicleId: string | number | null = null;

export function VehiclePhotoBox({
  vehicle,
  token,
  containerStyle,
  iconSize = 36,
  compact = false,
  onMediaUpdated,
}: VehiclePhotoBoxProps) {
  const [sheetOpen, setSheetOpen] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [attributionOpen, setAttributionOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [lastAsset, setLastAsset] = useState<PendingAsset | null>(null);
  const refreshAttemptedForUrl = useRef<string | null>(null);
  const { getIcon } = useVehicleIcons();
  const vehicleIconType = getIcon(vehicle.id);

  const isCustom = Boolean(vehicle.has_custom_photo || vehicle.image_source === 'custom');
  const isCatalog = vehicle.image_source === 'catalog' && Boolean(vehicle.image_attribution);

  // Recover camera capture if Android OS recreated MainActivity while Camera app was foregrounded
  useEffect(() => {
    if (!token || String(pendingCameraVehicleId) !== String(vehicle.id)) return;
    ImagePicker.getPendingResultAsync()
      .then((pending) => {
        const first: any = Array.isArray(pending) ? pending[0] : pending;
        if (!first || first.canceled || !first.assets?.[0]) return;
        pendingCameraVehicleId = null;
        const a = first.assets[0];
        performUpload({
          uri: a.uri,
          mimeType: a.mimeType,
          fileName: a.fileName || `camera-${Date.now()}.jpg`,
        });
      })
      .catch(() => {});
  }, [token, vehicle.id]);

  // Renew expiring temporary signed URL automatically without caching permanently
  useEffect(() => {
    if (!token || !vehicle.image_expires_at || !isCustom) return;
    const expiresAt = new Date(vehicle.image_expires_at).getTime();
    if (!Number.isFinite(expiresAt)) return;
    const remainingMs = expiresAt - Date.now();
    if (remainingMs > 120_000) return;
    if (refreshAttemptedForUrl.current === vehicle.image_url) return;

    refreshAttemptedForUrl.current = vehicle.image_url ?? null;
    api
      .refreshVehiclePhoto(token, vehicle.id)
      .then((media) => onMediaUpdated(vehicle.id, media))
      .catch(() => {});
  }, [token, vehicle.id, vehicle.image_url, vehicle.image_expires_at, isCustom, onMediaUpdated]);

  const handleImageLoadError = () => {
    if (!token || !vehicle.image_url) return;
    if (refreshAttemptedForUrl.current === vehicle.image_url) return;
    refreshAttemptedForUrl.current = vehicle.image_url;
    api
      .refreshVehiclePhoto(token, vehicle.id)
      .then((media) => {
        if (media?.image_url && media.image_url !== vehicle.image_url) {
          onMediaUpdated(vehicle.id, media);
        }
      })
      .catch(() => {});
  };

  const performUpload = async (asset: PendingAsset) => {
    if (!token) {
      setUploadError('Sessão expirada. Entre novamente para enviar a foto.');
      setSheetOpen(true);
      return;
    }
    setBusy(true);
    setUploadError(null);
    setLastAsset(asset);
    try {
      const media = await api.uploadVehiclePhoto(token, vehicle.id, asset);
      refreshAttemptedForUrl.current = null;
      setLastAsset(null);
      onMediaUpdated(vehicle.id, media);
      setSheetOpen(false);
    } catch (err: any) {
      // Previous valid photo remains intact on failure; reopen sheet so user can retry or cancel
      setUploadError(err?.message || 'Não foi possível enviar a foto. A foto anterior foi mantida.');
      setSheetOpen(true);
    } finally {
      setBusy(false);
    }
  };

  const launchExternalCamera = async () => {
    setCameraOpen(false);
    setSheetOpen(false);
    await new Promise((r) => setTimeout(r, 400));
    try {
      pendingCameraVehicleId = vehicle.id;
      const res = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        cameraType: ImagePicker.CameraType.back,
        allowsEditing: true,
        aspect: [4, 3],
        quality: 0.85,
        exif: false,
      });
      pendingCameraVehicleId = null;
      if (res.canceled || !res.assets?.[0]) return;
      const asset = res.assets[0];
      await performUpload({
        uri: asset.uri,
        mimeType: asset.mimeType,
        fileName: asset.fileName || `camera-${Date.now()}.jpg`,
      });
    } catch (err: any) {
      pendingCameraVehicleId = null;
      const msg = err?.message || 'Não foi possível abrir a câmera neste aparelho.';
      setUploadError(msg);
      Alert.alert('Erro ao abrir a câmera', msg);
    }
  };

  const pickFromCamera = async () => {
    setUploadError(null);
    // Close sheet Modal completely before requesting permissions or opening camera Modal on Android/iOS
    setSheetOpen(false);
    await new Promise((r) => setTimeout(r, 400));
    try {
      let perm = await ExpoCamera.getCameraPermissionsAsync();
      if (!perm.granted) {
        perm = await ExpoCamera.requestCameraPermissionsAsync();
      }
      if (!perm.granted) {
        Alert.alert(
          'Permissão da câmera',
          'Ative a permissão de câmera nas configurações do aparelho para fotografar o veículo.',
          [
            { text: 'Cancelar', style: 'cancel' },
            { text: 'Configurações', onPress: () => Linking.openSettings() },
          ]
        );
        return;
      }

      setCameraOpen(true);
    } catch (err: any) {
      const msg = err?.message || 'Não foi possível abrir a câmera neste aparelho.';
      setUploadError(msg);
      Alert.alert('Erro ao abrir a câmera', msg);
    }
  };

  const pickFromGallery = async () => {
    setUploadError(null);
    setSheetOpen(false);
    await new Promise((r) => setTimeout(r, 400));
    try {
      let perm = await ImagePicker.getMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      }
      if (!perm.granted) {
        Alert.alert(
          'Permissão de fotos',
          'Ative o acesso às fotos nas configurações do aparelho para escolher uma imagem.',
          [
            { text: 'Cancelar', style: 'cancel' },
            { text: 'Configurações', onPress: () => Linking.openSettings() },
          ]
        );
        return;
      }

      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [4, 3],
        quality: 0.85,
        exif: false,
      });
      if (res.canceled || !res.assets?.[0]) return;
      const asset = res.assets[0];
      await performUpload({
        uri: asset.uri,
        mimeType: asset.mimeType,
        fileName: asset.fileName || `gallery-${Date.now()}.jpg`,
      });
    } catch (err: any) {
      const msg = err?.message || 'Não foi possível abrir a galeria.';
      setUploadError(msg);
      Alert.alert('Erro ao abrir a galeria', msg);
    }
  };

  const handleRemove = async () => {
    if (!token) return;
    setBusy(true);
    setUploadError(null);
    try {
      const media = await api.deleteVehiclePhoto(token, vehicle.id);
      refreshAttemptedForUrl.current = null;
      setLastAsset(null);
      onMediaUpdated(vehicle.id, media);
      setSheetOpen(false);
    } catch (err: any) {
      setUploadError(err?.message || 'Não foi possível remover a foto.');
    } finally {
      setBusy(false);
    }
  };

  const sourceLabel = isCustom
    ? 'Foto própria do veículo'
    : isCatalog
      ? 'Imagem ilustrativa do modelo'
      : 'Imagem ilustrativa por categoria';

  return (
    <>
      <TouchableOpacity
        style={[styles.box, containerStyle]}
        activeOpacity={0.85}
        onPress={() => {
          setUploadError(null);
          setSheetOpen(true);
        }}
        accessibilityRole="button"
        accessibilityLabel={`Foto do veículo ${vehicle.plate}. Toque para enviar ou alterar`}
      >
        {vehicle.image_url ? (
          <Image
            key={`${vehicle.id}:${vehicle.image_source ?? ''}:${vehicle.image_updated_at ?? vehicle.image_url}`}
            source={{ uri: vehicle.image_url }}
            style={styles.img}
            resizeMode={isCustom || isCatalog ? 'cover' : 'contain'}
            onError={handleImageLoadError}
          />
        ) : (
          <VehicleTypeIcon type={vehicleIconType} size={iconSize} color="#9CA3AF" />
        )}

        {busy ? (
          <View style={styles.busyOverlay}>
            <ActivityIndicator size="small" color="#FFFFFF" />
          </View>
        ) : (
          <View style={[styles.cameraBadge, compact && styles.cameraBadgeCompact]}>
            <Camera size={compact ? 11 : 13} color={COLORS.onPrimary} />
          </View>
        )}

        {isCatalog && !compact && (
          <TouchableOpacity
            style={styles.illustrativePill}
            activeOpacity={0.8}
            onPress={(e) => {
              e?.stopPropagation?.();
              setAttributionOpen(true);
            }}
            hitSlop={{ top: 6, right: 6, bottom: 6, left: 6 }}
          >
            <Info size={9} color="#F8FAFC" />
            <Text style={styles.illustrativeText}>Ilustrativa</Text>
          </TouchableOpacity>
        )}
      </TouchableOpacity>

      {/* Modal de gerenciamento de foto */}
      {sheetOpen && (
      <Modal
        visible={sheetOpen}
        transparent
        animationType="fade"
        onRequestClose={() => !busy && setSheetOpen(false)}
      >
        <View style={styles.backdrop}>
          <View style={styles.sheet}>
            <View style={styles.sheetHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.sheetTitle}>Foto do veículo</Text>
                <Text style={styles.sheetSub} numberOfLines={1}>
                  {vehicle.plate} · {vehicle.title || vehicle.model}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => !busy && setSheetOpen(false)}
                style={styles.closeBtn}
                disabled={busy}
              >
                <X size={18} color="#374151" />
              </TouchableOpacity>
            </View>

            <View style={styles.previewWrap}>
              {vehicle.image_url ? (
                <Image
                  key={`modal:${vehicle.id}:${vehicle.image_source ?? ''}:${vehicle.image_updated_at ?? vehicle.image_url}`}
                  source={{ uri: vehicle.image_url }}
                  style={styles.previewImg}
                  resizeMode={isCustom || isCatalog ? 'cover' : 'contain'}
                />
              ) : (
                <VehicleTypeIcon type={vehicleIconType} size={48} color="#9CA3AF" />
              )}
              <View style={styles.sourceTag}>
                <Text style={styles.sourceTagText}>{sourceLabel}</Text>
              </View>
            </View>

            {uploadError && (
              <View style={styles.errorBox}>
                <AlertCircle size={16} color="#DC2626" />
                <Text style={styles.errorText}>{uploadError}</Text>
                {lastAsset && (
                  <TouchableOpacity
                    style={styles.retryInlineBtn}
                    onPress={() => performUpload(lastAsset)}
                    disabled={busy}
                  >
                    <RefreshCw size={13} color="#FFFFFF" />
                    <Text style={styles.retryInlineText}>Tentar</Text>
                  </TouchableOpacity>
                )}
              </View>
            )}

            <View style={styles.actionsList}>
              <TouchableOpacity
                style={styles.actionItem}
                activeOpacity={0.8}
                onPress={pickFromCamera}
                disabled={busy}
              >
                <Camera size={18} color="#111827" />
                <Text style={styles.actionText}>
                  {isCustom ? 'Substituir pela câmera' : 'Tirar foto com câmera'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.actionItem}
                activeOpacity={0.8}
                onPress={pickFromGallery}
                disabled={busy}
              >
                <ImageIcon size={18} color="#111827" />
                <Text style={styles.actionText}>
                  {isCustom ? 'Substituir da galeria' : 'Escolher da galeria'}
                </Text>
              </TouchableOpacity>

              {isCatalog && (
                <TouchableOpacity
                  style={styles.actionItem}
                  activeOpacity={0.8}
                  onPress={() => {
                    setSheetOpen(false);
                    setTimeout(() => setAttributionOpen(true), 350);
                  }}
                  disabled={busy}
                >
                  <Info size={18} color="#1D4ED8" />
                  <Text style={[styles.actionText, { color: '#1D4ED8' }]}>
                    Créditos e licença da imagem
                  </Text>
                </TouchableOpacity>
              )}

              {isCustom && (
                <TouchableOpacity
                  style={[styles.actionItem, styles.deleteAction]}
                  activeOpacity={0.8}
                  onPress={handleRemove}
                  disabled={busy}
                >
                  <Trash2 size={18} color="#DC2626" />
                  <Text style={[styles.actionText, { color: '#DC2626' }]}>
                    Remover foto própria
                  </Text>
                </TouchableOpacity>
              )}
            </View>

            {busy && (
              <View style={styles.loadingRow}>
                <ActivityIndicator size="small" color={COLORS.primary} />
                <Text style={styles.loadingLabel}>Processando e enviando imagem…</Text>
              </View>
            )}
          </View>
        </View>
      </Modal>
      )}

      {/* Modal de créditos / licença da imagem de catálogo */}
      {attributionOpen && Boolean(vehicle.image_attribution) && (
      <Modal
        visible
        transparent
        animationType="fade"
        onRequestClose={() => setAttributionOpen(false)}
      >
        <View style={styles.backdrop}>
          <View style={styles.sheet}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Imagem ilustrativa</Text>
              <TouchableOpacity
                onPress={() => setAttributionOpen(false)}
                style={styles.closeBtn}
              >
                <X size={18} color="#374151" />
              </TouchableOpacity>
            </View>
            <Text style={styles.attrNote}>
              Esta imagem representa o modelo identificado pela placa e tem caráter meramente
              ilustrativo (cor, versão ou ano podem diferir). Você pode enviar a foto real do seu
              veículo tocando no botão da câmera.
            </Text>
            {vehicle.image_attribution && (
              <View style={styles.attrBox}>
                <Text style={styles.attrRow}>
                  <Text style={styles.attrKey}>Fonte: </Text>
                  {vehicle.image_attribution.source_label}
                </Text>
                <Text style={styles.attrRow}>
                  <Text style={styles.attrKey}>Autor: </Text>
                  {vehicle.image_attribution.author}
                </Text>
                <Text style={styles.attrRow}>
                  <Text style={styles.attrKey}>Licença: </Text>
                  {vehicle.image_attribution.license_name}
                </Text>
                {vehicle.image_attribution.commons_page_url && (
                  <TouchableOpacity
                    style={styles.linkBtn}
                    onPress={() =>
                      Linking.openURL(vehicle.image_attribution!.commons_page_url!)
                    }
                  >
                    <ExternalLink size={14} color="#2563EB" />
                    <Text style={styles.linkText}>Ver arquivo e licença originais</Text>
                  </TouchableOpacity>
                )}
              </View>
            )}
          </View>
        </View>
      </Modal>
      )}

      {cameraOpen && (
      <InAppCameraModal
        visible={cameraOpen}
        onClose={() => setCameraOpen(false)}
        onCaptured={async (asset) => {
          setCameraOpen(false);
          await new Promise((r) => setTimeout(r, 350));
          await performUpload(asset);
        }}
        onFallbackExternalCamera={launchExternalCamera}
      />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  box: {
    position: 'relative',
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
    borderRadius: 12,
    backgroundColor: '#F3F4F6',
  },
  img: {
    width: '100%',
    height: '100%',
  },
  busyOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  cameraBadge: {
    position: 'absolute',
    right: 4,
    bottom: 4,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: COLORS.primary,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  cameraBadgeCompact: {
    width: 19,
    height: 19,
    borderRadius: 10,
    right: 2,
    bottom: 2,
  },
  illustrativePill: {
    position: 'absolute',
    left: 4,
    top: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: 'rgba(15, 23, 42, 0.72)',
  },
  illustrativeText: {
    fontFamily: FONTS.semiBold,
    fontSize: 8.5,
    color: '#F8FAFC',
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'center',
    padding: 20,
  },
  sheet: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 18,
    gap: 14,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  sheetTitle: {
    fontFamily: FONTS.bold,
    fontSize: 17,
    color: '#111827',
  },
  sheetSub: {
    fontFamily: FONTS.regular,
    fontSize: 12.5,
    color: '#6B7280',
    marginTop: 2,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F3F4F6',
    justifyContent: 'center',
    alignItems: 'center',
  },
  previewWrap: {
    height: 170,
    borderRadius: 14,
    backgroundColor: '#F3F4F6',
    overflow: 'hidden',
    justifyContent: 'center',
    alignItems: 'center',
  },
  previewImg: {
    width: '100%',
    height: '100%',
  },
  sourceTag: {
    position: 'absolute',
    left: 10,
    bottom: 10,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: 'rgba(17, 24, 39, 0.78)',
  },
  sourceTagText: {
    fontFamily: FONTS.semiBold,
    fontSize: 11,
    color: '#FFFFFF',
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: 12,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  errorText: {
    flex: 1,
    fontFamily: FONTS.regular,
    fontSize: 12,
    color: '#991B1B',
  },
  retryInlineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#DC2626',
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 8,
  },
  retryInlineText: {
    fontFamily: FONTS.bold,
    fontSize: 11.5,
    color: '#FFFFFF',
  },
  actionsList: {
    gap: 8,
  },
  actionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 13,
    paddingHorizontal: 14,
    borderRadius: 14,
    backgroundColor: '#F9FAFB',
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  deleteAction: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
  },
  actionText: {
    fontFamily: FONTS.semiBold,
    fontSize: 14,
    color: '#111827',
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingTop: 2,
  },
  loadingLabel: {
    fontFamily: FONTS.medium,
    fontSize: 12.5,
    color: '#4B5563',
  },
  attrNote: {
    fontFamily: FONTS.regular,
    fontSize: 13,
    color: '#4B5563',
    lineHeight: 19,
  },
  attrBox: {
    backgroundColor: '#F9FAFB',
    borderRadius: 14,
    padding: 12,
    gap: 6,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  attrRow: {
    fontFamily: FONTS.regular,
    fontSize: 13,
    color: '#1F2937',
  },
  attrKey: {
    fontFamily: FONTS.bold,
  },
  linkBtn: {
    marginTop: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  linkText: {
    fontFamily: FONTS.semiBold,
    fontSize: 13,
    color: '#2563EB',
  },
});
