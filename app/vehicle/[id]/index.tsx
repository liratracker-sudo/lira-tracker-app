import React, {
  useState,
  useEffect,
  useCallback,
  useRef,
  useMemo,
} from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  ScrollView,
  Image,
  Dimensions,
  Animated,
  PanResponder,
  Alert,
  Linking,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import Mapbox from '@rnmapbox/maps';
import { ConfirmDialog, ConfirmDialogType } from '../../../components/ConfirmDialog';
import { ShareModal } from '../../../components/ShareModal';
import { AnchorModal, formatAnchorRadius } from '../../../components/AnchorModal';
import {
  ChevronLeft,
  Signal,
  BatteryFull,
  Power,
  Lock,
  Unlock,
  Anchor,
  ChevronRight,
  Car,
  PlugZap,
  Layers,
  Crosshair,
  AlertCircle,
  User,
  KeyRound,
  Share2,
  Compass,
  ShieldCheck,
} from 'lucide-react-native';
import { COLORS, FONTS, FONT_SCALE } from '../../../constants/theme';
import { useAuth } from '../../../contexts/AuthContext';
import {
  VEHICLE_TOP_IMAGES,
  getVehicleMapImageKey,
  useVehicleIcons,
  type VehicleIconType,
} from '../../../contexts/VehicleIconContext';
import { api, Vehicle, AnchorInfo, SnapPayload, VehicleMediaResponse } from '../../../services/api';
import { MapErrorBoundary } from '../../../components/MapErrorBoundary';
import { VehiclePhotoBox } from '../../../components/VehiclePhotoBox';

const { height: SH, width: SW } = Dimensions.get('window');

// Altura total do Animated.View do bottom sheet (cobre a tela)
const SHEET_FULL_H = SH;

const ANCHOR_RADII = [50, 100, 200, 500];

function signalColor(level: number) {
  if (level >= 3) return '#10B981';
  if (level >= 2) return '#F59E0B';
  return '#EF4444';
}

function signalLabel(level: number) {
  if (level >= 4) return 'Excelente';
  if (level >= 3) return 'Ótimo';
  if (level >= 2) return 'Regular';
  if (level >= 1) return 'Fraco';
  return 'Sem sinal';
}

/** Distância em metros entre dois pontos geográficos */
function haversineMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/**
 * Azimute inicial em graus de (lat1, lng1) para (lat2, lng2).
 * 0° = Norte, 90° = Leste, 180° = Sul, 270° = Oeste.
 */
function calculateBearing(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const phi1 = (lat1 * Math.PI) / 180;
  const phi2 = (lat2 * Math.PI) / 180;
  const y = Math.sin(dLng) * Math.cos(phi2);
  const x =
    Math.cos(phi1) * Math.sin(phi2) -
    Math.sin(phi1) * Math.cos(phi2) * Math.cos(dLng);
  const bearing = (Math.atan2(y, x) * 180) / Math.PI;
  return ((bearing % 360) + 360) % 360;
}

/** Menor diferença angular (ex: 350° para 10° resulta em +20°, não -340°) */
function getShortestAngleDelta(fromAngle: number, toAngle: number): number {
  return ((toAngle - fromAngle + 540) % 360) - 180;
}

/** Normaliza lista de pontos retornados pela API /snap para coordenadas [lng, lat] */
function normalizePathPoints(rawPoints: any[]): [number, number][] {
  if (!Array.isArray(rawPoints)) return [];
  const coords: [number, number][] = [];

  for (const pt of rawPoints) {
    if (!pt) continue;
    let lat: number | null = null;
    let lng: number | null = null;

    if (Array.isArray(pt) && pt.length >= 2) {
      const v0 = Number(pt[0]);
      const v1 = Number(pt[1]);
      if (!isNaN(v0) && !isNaN(v1)) {
        if (Math.abs(v0) <= 90 && Math.abs(v1) > 90) {
          lat = v0;
          lng = v1;
        } else if (v0 < -30 && v1 > -35 && v1 < 10) {
          lng = v0;
          lat = v1;
        } else if (v1 < -30 && v0 > -35 && v0 < 10) {
          lng = v1;
          lat = v0;
        } else {
          lng = v0;
          lat = v1;
        }
      }
    } else if (typeof pt === 'object') {
      const rawLat = pt.latitude ?? pt.lat;
      const rawLng = pt.longitude ?? pt.lng;
      if (rawLat !== undefined && rawLng !== undefined) {
        lat = Number(rawLat);
        lng = Number(rawLng);
      }
    }

    if (lat !== null && lng !== null && !isNaN(lat) && !isNaN(lng)) {
      coords.push([lng, lat]);
    }
  }

  return coords;
}

function createGeoJSONCircle(
  center: [number, number],
  radiusInMeters: number,
  points = 64
) {
  const [lng, lat] = center;
  const coords: [number, number][] = [];
  const distanceX = radiusInMeters / (111.32 * 1000 * Math.cos((lat * Math.PI) / 180));
  const distanceY = radiusInMeters / (110.574 * 1000);
  for (let i = 0; i < points; i++) {
    const theta = (i / points) * (2 * Math.PI);
    const x = distanceX * Math.cos(theta);
    const y = distanceY * Math.sin(theta);
    coords.push([lng + x, lat + y]);
  }
  coords.push(coords[0]);
  return {
    type: 'Feature' as const,
    geometry: {
      type: 'Polygon' as const,
      coordinates: [coords],
    },
    properties: {},
  };
}

interface MapContentProps {
  vehicle: Vehicle;
  anchor: AnchorInfo;
  mapStyle: string;
  isFollowing: boolean;
  onUserInteracted: () => void;
  cameraRef: React.RefObject<Mapbox.Camera>;
  currentCoordsRef: React.MutableRefObject<[number, number] | null>;
  token: string | null;
  vehicleIconType: VehicleIconType;
}

function MapContent({
  vehicle,
  anchor,
  mapStyle,
  isFollowing,
  onUserInteracted,
  cameraRef,
  currentCoordsRef,
  token,
  vehicleIconType,
}: MapContentProps) {
  const vLat = vehicle?.latitude ?? vehicle?.position?.lat;
  const vLng = vehicle?.longitude ?? vehicle?.position?.lng;
  const hasValidCoords =
    typeof vLat === 'number' &&
    typeof vLng === 'number' &&
    !isNaN(vLat) &&
    !isNaN(vLng) &&
    !(vLat === 0 && vLng === 0);

  if (!hasValidCoords) {
    return (
      <View style={mapStyles.waitingContainer}>
        <AlertCircle size={32} color={COLORS.primary} style={{ marginBottom: 8 }} />
        <Text style={mapStyles.waitingTitle}>Sem posição</Text>
        <Text style={mapStyles.waitingSubtitle}>
          O veículo ainda não possui coordenadas registradas.
        </Text>
      </View>
    );
  }

  const rawLng = Number(vLng);
  const rawLat = Number(vLat);
  const rawCourse = Number(vehicle.position?.course ?? vehicle.position?.heading ?? 0);
  const rawSpeed = Number(vehicle.position?.speed_kmh ?? 0);
  const rawRecordedAt =
    vehicle.recorded_at ??
    vehicle.position?.recorded_at ??
    vehicle.raw?.recorded_at ??
    vehicle.raw?.timestamp ??
    new Date().toISOString();

  // Estados dos recursos GeoJSON
  const [carFeature, setCarFeature] = useState<any>(() => ({
    type: 'Feature',
    geometry: {
      type: 'Point',
      coordinates: [rawLng, rawLat],
    },
    properties: {
      bearing: rawSpeed > 1 ? rawCourse : 0,
    },
  }));

  const [trailFeature, setTrailFeature] = useState<any>(null);

  // Referências para rastreamento contínuo e interpolação
  const currentLngRef = useRef<number>(rawLng);
  const currentLatRef = useRef<number>(rawLat);
  const currentBearingRef = useRef<number>(rawSpeed > 1 ? rawCourse : 0);
  const lastRecordedAtRef = useRef<string>(rawRecordedAt);
  const trailHistoryRef = useRef<[number, number][]>([]);
  const currentSegmentIndexRef = useRef<number>(0);
  const lastRequestIdRef = useRef<number>(0);
  const isFirstLoadRef = useRef<boolean>(true);

  // Animação de posição ao longo do caminho pelas ruas
  const pathAnimRef = useRef<{
    active: boolean;
    points: [number, number][];
    cumDists: number[];
    totalDistance: number;
    startTime: number;
    duration: number;
  }>({
    active: false,
    points: [],
    cumDists: [],
    totalDistance: 0,
    startTime: 0,
    duration: 10000,
  });

  // Animação de rotação suave pelo menor ângulo
  const rotAnimRef = useRef<{
    active: boolean;
    startBearing: number;
    deltaBearing: number;
    targetBearing: number;
    startTime: number;
    duration: number;
  }>({
    active: false,
    startBearing: 0,
    deltaBearing: 0,
    targetBearing: 0,
    startTime: 0,
    duration: 400,
  });

  // Atualiza coordenadas compartilhadas para a câmera
  useEffect(() => {
    currentCoordsRef.current = [currentLngRef.current, currentLatRef.current];
  });

  // ── Atualização quando nova posição da API chega ─────────────────────────
  useEffect(() => {
    const now = Date.now();

    if (isFirstLoadRef.current) {
      isFirstLoadRef.current = false;
      currentLngRef.current = rawLng;
      currentLatRef.current = rawLat;
      currentCoordsRef.current = [rawLng, rawLat];
      trailHistoryRef.current = [[rawLng, rawLat]];
      lastRecordedAtRef.current = rawRecordedAt;

      // Se carro parado, inicia com 0 (apontando pro norte). Se em movimento, usa course.
      const initialBearing = rawSpeed > 1 ? rawCourse : 0;
      currentBearingRef.current = initialBearing;

      setCarFeature({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [rawLng, rawLat] },
        properties: { bearing: initialBearing },
      });
      return;
    }

    const prevLng = currentLngRef.current;
    const prevLat = currentLatRef.current;
    const distToTarget = haversineMeters(prevLat, prevLng, rawLat, rawLng);

    // Carro parado no mesmo lugar: não mova nem gire
    if (distToTarget < 1.0 && rawSpeed <= 0.5) {
      return;
    }

    // Regra 5: Se nova posição chegar no meio da animação, continue a partir de onde o carrinho está.
    // Não teleporte o carrinho.
    if (pathAnimRef.current.active) {
      const activePts = pathAnimRef.current.points;
      const k = currentSegmentIndexRef.current;
      if (activePts.length > 0) {
        trailHistoryRef.current.push(...activePts.slice(0, k + 1));
      }
      trailHistoryRef.current.push([prevLng, prevLat]);
      if (trailHistoryRef.current.length > 35) {
        trailHistoryRef.current = trailHistoryRef.current.slice(-35);
      }
      pathAnimRef.current.active = false;
    }

    const requestId = ++lastRequestIdRef.current;
    const fromRecordedAt = lastRecordedAtRef.current || new Date(now - 10000).toISOString();
    const toRecordedAt = rawRecordedAt;

    // Duração igual ao tempo entre as duas posições (mínimo 3 s, máximo 45 s)
    let calculatedDurationMs = 10000;
    try {
      const tFrom = new Date(fromRecordedAt).getTime();
      const tTo = new Date(toRecordedAt).getTime();
      if (!isNaN(tFrom) && !isNaN(tTo) && tTo > tFrom) {
        calculatedDurationMs = tTo - tFrom;
      }
    } catch {}
    const durationMs = Math.min(45000, Math.max(3000, calculatedDurationMs));

    const snapPayload: SnapPayload = {
      vehicle_id: String(vehicle.id),
      from: {
        latitude: prevLat,
        longitude: prevLng,
        recorded_at: fromRecordedAt,
      },
      to: {
        latitude: rawLat,
        longitude: rawLng,
        recorded_at: toRecordedAt,
        speed_kmh: rawSpeed,
      },
    };

    const startMoveAnimation = (rawPoints: any[]) => {
      let pts = normalizePathPoints(rawPoints);
      if (pts.length < 2) {
        pts = [[prevLng, prevLat], [rawLng, rawLat]];
      }

      // Regra 5: Ponto inicial é EXATAMENTE onde o carrinho está no momento
      pts[0] = [prevLng, prevLat];
      pts[pts.length - 1] = [rawLng, rawLat];

      // Distâncias acumuladas
      const cumDists: number[] = [0];
      let totalDist = 0;
      for (let i = 0; i < pts.length - 1; i++) {
        const d = haversineMeters(pts[i][1], pts[i][0], pts[i + 1][1], pts[i + 1][0]);
        totalDist += d;
        cumDists.push(totalDist);
      }

      if (totalDist < 0.5) {
        return;
      }

      currentSegmentIndexRef.current = 0;
      lastRecordedAtRef.current = toRecordedAt;

      // Regra 3: Gire o carrinho para a direção do trecho atual, com giro suave pelo menor ângulo
      const firstBearing = calculateBearing(pts[0][1], pts[0][0], pts[1][1], pts[1][0]);
      const deltaBearing = getShortestAngleDelta(currentBearingRef.current, firstBearing);
      if (Math.abs(deltaBearing) > 0.5) {
        rotAnimRef.current = {
          startBearing: currentBearingRef.current,
          deltaBearing,
          targetBearing: currentBearingRef.current + deltaBearing,
          startTime: Date.now(),
          duration: Math.min(500, durationMs * 0.3),
          active: true,
        };
      }

      pathAnimRef.current = {
        active: true,
        points: pts,
        cumDists,
        totalDistance: totalDist,
        startTime: Date.now(),
        duration: durationMs,
      };
    };

    // 1. Chama POST /api/mobile/snap
    if (token) {
      api.snap(token, snapPayload)
        .then((res) => {
          if (requestId !== lastRequestIdRef.current) return;

          // Regra 2: Resposta "action"
          if (res.action === 'ignore') {
            // Salto impossível; não mova o carrinho
            return;
          }

          if (res.action === 'stay') {
            // GPS tremendo com o carro parado; não mova nem gire
            pathAnimRef.current.active = false;
            rotAnimRef.current.active = false;
            return;
          }

          if (res.action === 'move') {
            startMoveAnimation(res.path ?? []);
            return;
          }

          startMoveAnimation([[prevLng, prevLat], [rawLng, rawLat]]);
        })
        .catch((err) => {
          if (requestId !== lastRequestIdRef.current) return;
          console.warn('[MapContent] Chamada /snap falhou, usando linha reta (Regra 6):', err);
          // Regra 6: Se a chamada falhar, anime em linha reta e mantenha as regras 3 e 4
          startMoveAnimation([[prevLng, prevLat], [rawLng, rawLat]]);
        });
    } else {
      startMoveAnimation([[prevLng, prevLat], [rawLng, rawLat]]);
    }
  }, [rawLat, rawLng, rawSpeed, rawCourse, rawRecordedAt, token]);

  // ── Loop de animação contínua (60 FPS com requestAnimationFrame) ────────
  useEffect(() => {
    let animId: number;

    const tick = () => {
      const now = Date.now();
      let changed = false;

      // 1. Movimento do carrinho ao longo do caminho das ruas
      if (pathAnimRef.current.active) {
        const { points, cumDists, totalDistance, startTime, duration } = pathAnimRef.current;
        const elapsed = now - startTime;
        const p = Math.min(1, elapsed / duration);
        const currentDist = p * totalDistance;

        // Encontra o segmento k correspondente à distância percorrida
        let k = 0;
        for (let i = 0; i < points.length - 1; i++) {
          if (currentDist >= cumDists[i] && currentDist <= cumDists[i + 1]) {
            k = i;
            break;
          }
          if (i === points.length - 2) {
            k = i;
          }
        }

        // Regra 3: Em cada trecho, gire o carrinho para a direção do trecho atual pelo menor ângulo
        if (k !== currentSegmentIndexRef.current) {
          currentSegmentIndexRef.current = k;
          const nextSegBearing = calculateBearing(
            points[k][1],
            points[k][0],
            points[k + 1][1],
            points[k + 1][0]
          );
          const delta = getShortestAngleDelta(currentBearingRef.current, nextSegBearing);
          if (Math.abs(delta) > 0.5) {
            rotAnimRef.current = {
              startBearing: currentBearingRef.current,
              deltaBearing: delta,
              targetBearing: currentBearingRef.current + delta,
              startTime: now,
              duration: 400,
              active: true,
            };
          }
        }

        // Interpolação no segmento k
        const segStartDist = cumDists[k];
        const segEndDist = cumDists[k + 1] || totalDistance;
        const segLen = segEndDist - segStartDist;
        const segP = segLen > 0 ? Math.min(1, Math.max(0, (currentDist - segStartDist) / segLen)) : 1;

        const curLng = points[k][0] + (points[k + 1][0] - points[k][0]) * segP;
        const curLat = points[k][1] + (points[k + 1][1] - points[k][1]) * segP;

        currentLngRef.current = curLng;
        currentLatRef.current = curLat;
        currentCoordsRef.current = [curLng, curLat];
        changed = true;

        if (p >= 1) {
          pathAnimRef.current.active = false;
          trailHistoryRef.current.push(...points);
          if (trailHistoryRef.current.length > 35) {
            trailHistoryRef.current = trailHistoryRef.current.slice(-35);
          }
        }
      }

      // 2. Giro suave pelo menor ângulo
      if (rotAnimRef.current.active) {
        const { startBearing, deltaBearing, targetBearing, startTime, duration } = rotAnimRef.current;
        const elapsed = now - startTime;
        const p = Math.min(1, elapsed / duration);
        const curBearing = startBearing + deltaBearing * p;

        currentBearingRef.current = ((curBearing % 360) + 360) % 360;
        changed = true;

        if (p >= 1) {
          rotAnimRef.current.active = false;
          currentBearingRef.current = ((targetBearing % 360) + 360) % 360;
        }
      }

      // 3. Atualização GeoJSON do carrinho e da linha
      if (changed) {
        const curLng = currentLngRef.current;
        const curLat = currentLatRef.current;
        const curBearing = currentBearingRef.current;

        setCarFeature({
          type: 'Feature',
          geometry: {
            type: 'Point',
            coordinates: [curLng, curLat],
          },
          properties: {
            bearing: curBearing,
          },
        });

        // Regra 4: Linha do trajeto desenha só até a posição atual do carrinho, crescendo junto com ele.
        // Nunca desenhe a linha até o próximo ponto antes de o carrinho chegar.
        let lineCoords: [number, number][] = [];
        if (pathAnimRef.current.active) {
          const pts = pathAnimRef.current.points;
          const k = currentSegmentIndexRef.current;
          lineCoords = [
            ...trailHistoryRef.current,
            ...pts.slice(0, k + 1),
            [curLng, curLat],
          ];
        } else {
          lineCoords = [
            ...trailHistoryRef.current,
            [curLng, curLat],
          ];
        }

        // Remove duplicados consecutivos
        const cleanCoords: [number, number][] = [];
        for (let i = 0; i < lineCoords.length; i++) {
          if (i === 0) {
            cleanCoords.push(lineCoords[i]);
          } else {
            const prev = cleanCoords[cleanCoords.length - 1];
            const curr = lineCoords[i];
            if (Math.abs(prev[0] - curr[0]) > 0.0000001 || Math.abs(prev[1] - curr[1]) > 0.0000001) {
              cleanCoords.push(curr);
            }
          }
        }

        if (cleanCoords.length >= 2) {
          setTrailFeature({
            type: 'Feature',
            geometry: {
              type: 'LineString',
              coordinates: cleanCoords,
            },
            properties: {},
          });
        }
      }

      animId = requestAnimationFrame(tick);
    };

    animId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(animId);
  }, []);

  // ── Âncora ─────────────────────────────────────────────────────────────
  const anchorShape = useMemo(() => {
    if (!anchor.active) return null;
    const aLng = anchor.lng ?? rawLng;
    const aLat = anchor.lat ?? rawLat;
    return createGeoJSONCircle([aLng, aLat], anchor.radius_m);
  }, [anchor.active, anchor.radius_m, anchor.lng, anchor.lat, rawLng, rawLat]);

  return (
    <Mapbox.MapView
      style={StyleSheet.absoluteFillObject}
      styleURL={mapStyle}
      logoEnabled
      attributionEnabled
      scaleBarEnabled={false}
      onTouchMove={onUserInteracted}
      onCameraChanged={(e: any) => {
        if (e.gestures?.isGestureActive) {
          onUserInteracted();
        }
      }}
    >
      <Mapbox.Camera
        ref={cameraRef}
        zoomLevel={14}
        centerCoordinate={[rawLng, rawLat]}
        animationDuration={0}
      />

      {/* Sprites superiores dos tipos de veículo registrados no Mapbox */}
      <Mapbox.Images images={VEHICLE_TOP_IMAGES} />

      {/* Rastro azul fino dos últimos 10 pontos */}
      {trailFeature && (
        <Mapbox.ShapeSource id="trailSource" shape={trailFeature}>
          <Mapbox.LineLayer
            id="trailLineLayer"
            style={{
              lineColor: '#2563EB',
              lineWidth: 2.5,
              lineCap: 'round',
              lineJoin: 'round',
            }}
          />
        </Mapbox.ShapeSource>
      )}

      {/* Círculo da âncora se ativa */}
      {anchor.active && anchorShape && (
        <Mapbox.ShapeSource id="anchorCircleSource" shape={anchorShape}>
          <Mapbox.FillLayer
            id="anchorFillLayer"
            style={{ fillColor: 'rgba(220, 38, 38, 0.20)' }}
          />
          <Mapbox.LineLayer
            id="anchorLineLayer"
            style={{
              lineColor: '#DC2626',
              lineWidth: 2.5,
              lineDasharray: [2, 2],
            }}
          />
        </Mapbox.ShapeSource>
      )}

      {/* Veículo com SymbolLayer, iconRotate pelo course e alinhado ao mapa */}
      <Mapbox.ShapeSource id="carLocationSource" shape={carFeature}>
        <Mapbox.SymbolLayer
          id="carSymbolLayer"
          style={{
            iconImage: getVehicleMapImageKey(vehicleIconType),
            iconSize: 0.5,
            iconRotate: ['get', 'bearing'],
            iconRotationAlignment: 'map',
            iconAllowOverlap: true,
            iconIgnorePlacement: true,
          }}
        />
      </Mapbox.ShapeSource>
    </Mapbox.MapView>
  );
}

export default function VehicleDetailScreen() {
  const { id, initial_anchor_active } = useLocalSearchParams<{
    id: string;
    initial_anchor_active?: string;
  }>();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { token } = useAuth();
  const { getIcon } = useVehicleIcons();

  const [vehicle, setVehicle] = useState<Vehicle | null>(null);
  const [anchor, setAnchor] = useState<AnchorInfo>(() => ({
    active: initial_anchor_active === 'true',
    radius_m: 50,
  }));
  const [anchorLoading, setAnchorLoading] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [cmdLoading, setCmdLoading] = useState<string | null>(null);
  const [mapStyle, setMapStyle] = useState<string>(Mapbox.StyleURL.Street);
  const [isFollowing, setIsFollowing] = useState<boolean>(true);
  const [confirmDialog, setConfirmDialog] = useState<{
    visible: boolean;
    type: ConfirmDialogType;
    title: string;
    description: string;
    confirmText?: string;
    onConfirm?: () => Promise<void>;
  }>({
    visible: false,
    type: 'bloquear',
    title: '',
    description: '',
  });
  const [showShareModal, setShowShareModal] = useState(false);
  const [showAnchorModal, setShowAnchorModal] = useState(false);

  const handleStreetView = useCallback(async () => {
    const lat =
      currentCoordsRef.current?.[1] ?? vehicle?.latitude ?? vehicle?.position?.lat;
    const lng =
      currentCoordsRef.current?.[0] ?? vehicle?.longitude ?? vehicle?.position?.lng;

    if (lat == null || lng == null || isNaN(Number(lat)) || isNaN(Number(lng))) {
      Alert.alert(
        'Localização indisponível',
        'Não foi possível obter a última coordenada deste veículo.'
      );
      return;
    }

    const url = `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${lat},${lng}`;
    try {
      const supported = await Linking.canOpenURL(url);
      if (supported) {
        await Linking.openURL(url);
      } else {
        await Linking.openURL(url);
      }
    } catch (e) {
      console.warn('[StreetView] Erro ao abrir Street View:', e);
      Alert.alert('Erro', 'Não foi possível abrir o Google Maps Street View.');
    }
  }, [vehicle]);

  const cameraRef = useRef<Mapbox.Camera>(null);
  const currentCoordsRef = useRef<[number, number] | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const hasCenteredOnLoadRef = useRef(false);

  // ── Bottom Sheet arrastável (3 posições: peek/mid/open, começa em peek) ──
  // Altura base do peek com 5 linhas: alça (~18) + cabeçalho (~42) + stats (~66) + comandos 1 (~44) + comandos 2 (~44) + testar rastreador (~44) + gaps (~40) = ~298px.
  // Com margem e respiro acima da barra de navegação do celular: 316px + 20 + max(insets.bottom, 24).
  const peekH = 316 + 20 + Math.max(insets.bottom, 24);
  const midH = Math.max(Math.round(SH * 0.48), peekH + 40);
  const openH = Math.round(SH * 0.82);

  const snapPeek = SH - peekH;
  const snapMid = SH - midH;
  const snapOpen = SH - openH;

  const snapPoints = useMemo(() => [snapPeek, snapMid, snapOpen], [snapPeek, snapMid, snapOpen]);

  const sheetTranslateY = useRef(new Animated.Value(snapPeek)).current;
  const currentSheetY = useRef(snapPeek);
  // 0 = peek, 1 = mid, 2 = open
  const snapIndexRef = useRef(0);

  useEffect(() => {
    if (snapIndexRef.current === 0) {
      sheetTranslateY.setValue(snapPeek);
      currentSheetY.current = snapPeek;
    }
  }, [snapPeek]);

  useEffect(() => {
    const listenerId = sheetTranslateY.addListener(({ value }) => {
      currentSheetY.current = value;
    });
    return () => sheetTranslateY.removeListener(listenerId);
  }, [sheetTranslateY]);

  const snapTo = useCallback(
    (snapY: number, idx: number) => {
      snapIndexRef.current = idx;
      Animated.spring(sheetTranslateY, {
        toValue: snapY,
        useNativeDriver: true,
        bounciness: 4,
        speed: 14,
      }).start();
    },
    [sheetTranslateY]
  );

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => false,
        onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dy) > 6,
        onPanResponderGrant: () => {
          sheetTranslateY.extractOffset();
        },
        onPanResponderMove: (_, g) => {
          const projected = currentSheetY.current + g.dy;
          if (projected >= snapOpen - 15 && projected <= snapPeek + 15) {
            sheetTranslateY.setValue(g.dy);
          }
        },
        onPanResponderRelease: (_, g) => {
          sheetTranslateY.flattenOffset();
          const cur = currentSheetY.current;
          // Decide snap baseado na velocidade e posição atual
          if (g.vy < -0.4 || g.dy < -40) {
            // arrasto para cima
            if (snapIndexRef.current === 0) snapTo(snapMid, 1);
            else snapTo(snapOpen, 2);
          } else if (g.vy > 0.4 || g.dy > 40) {
            // arrasto para baixo
            if (snapIndexRef.current === 2) snapTo(snapMid, 1);
            else snapTo(snapPeek, 0);
          } else {
            // sem velocidade forte: encaixa no snap mais próximo
            const dists = [
              Math.abs(cur - snapPeek),
              Math.abs(cur - snapMid),
              Math.abs(cur - snapOpen),
            ];
            const nearest = dists.indexOf(Math.min(...dists));
            snapTo(snapPoints[nearest], nearest);
          }
        },
      }),
    [sheetTranslateY, snapTo, snapPeek, snapMid, snapOpen, snapPoints]
  );

  // ── Busca de posição a cada 10 s (GET /api/mobile/vehicles/{id}) ────────
  const fetchData = useCallback(
    async (silent = false) => {
      if (!token || !id) return;
      try {
        if (!silent) {
          setLoading(true);
          setAnchorLoading(true);
        }
        setError(null);

        if (silent) {
          // Consultas periódicas: atualiza posição do veículo
          const veh = await api.getVehicle(token, id);
          setVehicle(veh);

          // Se a âncora foi ativada externamente, sincroniza para ativa
          if (veh.anchor_active) {
            setAnchor((prev) => ({
              ...prev,
              active: true,
              lat: prev.lat ?? veh.latitude ?? veh.position?.lat,
              lng: prev.lng ?? veh.longitude ?? veh.position?.lng,
            }));
          }

          const vLat = veh.latitude ?? veh.position?.lat;
          const vLng = veh.longitude ?? veh.position?.lng;
          if (
            typeof vLat === 'number' &&
            typeof vLng === 'number' &&
            !isNaN(vLat) &&
            !isNaN(vLng) &&
            !(vLat === 0 && vLng === 0)
          ) {
            currentCoordsRef.current = [vLng, vLat];
          }
        } else {
          // Primeira carga: busca veículo + âncora juntos
          const [veh, anch] = await Promise.all([
            api.getVehicle(token, id),
            api.getAnchor(token, id),
          ]);
          setVehicle(veh);

          // 1. Ao abrir o app e a tela do veículo, use o campo "anchor_active" de cada veículo
          // vindo de GET /api/mobile/vehicles (ou GET /api/mobile/anchor -> anchors[].active).
          const isAnchActive = Boolean(anch.active || veh.anchor_active);

          setAnchor({
            active: isAnchActive,
            radius_m: anch.radius_m || 50,
            lat: anch.lat ?? veh.latitude ?? veh.position?.lat,
            lng: anch.lng ?? veh.longitude ?? veh.position?.lng,
          });
          setAnchorLoading(false);

          const vLat = veh.latitude ?? veh.position?.lat;
          const vLng = veh.longitude ?? veh.position?.lng;
          if (
            typeof vLat === 'number' &&
            typeof vLng === 'number' &&
            !isNaN(vLat) &&
            !isNaN(vLng) &&
            !(vLat === 0 && vLng === 0)
          ) {
            currentCoordsRef.current = [vLng, vLat];
          }
        }
      } catch (err: any) {
        if (!silent) {
          setError(err.message ?? 'Erro ao carregar dados do veículo.');
          setAnchorLoading(false);
        }
      } finally {
        setLoading(false);
      }
    },
    [token, id]
  );

  useEffect(() => {
    fetchData();
    // Atualização estrita a cada 10 segundos
    intervalRef.current = setInterval(() => fetchData(true), 10_000);
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [fetchData]);

  // Ao abrir o detalhe, centralize a câmera no carro
  useEffect(() => {
    if (!vehicle) return;
    const vLat = vehicle.latitude ?? vehicle.position?.lat;
    const vLng = vehicle.longitude ?? vehicle.position?.lng;
    if (
      typeof vLat === 'number' &&
      typeof vLng === 'number' &&
      !isNaN(vLat) &&
      !isNaN(vLng) &&
      !(vLat === 0 && vLng === 0) &&
      !hasCenteredOnLoadRef.current
    ) {
      hasCenteredOnLoadRef.current = true;
      currentCoordsRef.current = [vLng, vLat];
      cameraRef.current?.setCamera({
        centerCoordinate: [vLng, vLat],
        zoomLevel: 14,
        animationDuration: 500,
      });
    }
  }, [vehicle]);

  // ── Câmera acompanha o carro suavemente (1000 ms a cada 1s) enquanto não arrastar ──
  useEffect(() => {
    if (!isFollowing) return;

    const followInterval = setInterval(() => {
      if (!isFollowing) return;
      const coords = currentCoordsRef.current;
      if (coords && coords[0] && coords[1] && !(coords[0] === 0 && coords[1] === 0)) {
        cameraRef.current?.setCamera({
          centerCoordinate: [coords[0], coords[1]],
          animationDuration: 1000,
        });
      }
    }, 1000);

    return () => clearInterval(followInterval);
  }, [isFollowing]);

  const handleCenter = useCallback(() => {
    setIsFollowing(true);
    const vLat = vehicle?.latitude ?? vehicle?.position?.lat;
    const vLng = vehicle?.longitude ?? vehicle?.position?.lng;
    const coords = currentCoordsRef.current ?? (
      typeof vLat === 'number' && typeof vLng === 'number' && !(vLat === 0 && vLng === 0)
        ? [vLng, vLat]
        : null
    );

    if (coords && coords[0] && coords[1] && !(coords[0] === 0 && coords[1] === 0)) {
      cameraRef.current?.setCamera({
        centerCoordinate: [coords[0], coords[1]],
        zoomLevel: 14,
        animationDuration: 600,
      });
    }
  }, [vehicle]);

  const handleUserInteracted = useCallback(() => {
    if (isFollowing) {
      setIsFollowing(false);
    }
  }, [isFollowing]);

  const toggleMapStyle = useCallback(() => {
    setMapStyle((prev) =>
      prev === Mapbox.StyleURL.Street
        ? Mapbox.StyleURL.SatelliteStreet
        : Mapbox.StyleURL.Street
    );
  }, []);

  const handleCommand = (action: 'block' | 'unblock') => {
    if (!token || !vehicle) return;
    const isBlock = action === 'block';

    setConfirmDialog({
      visible: true,
      type: isBlock ? 'bloquear' : 'desbloquear',
      title: isBlock ? 'Bloquear veículo?' : 'Desbloquear veículo?',
      description: isBlock
        ? `O veículo ${vehicle.plate} será bloqueado e não poderá ser ligado.`
        : `O veículo ${vehicle.plate} poderá ser ligado novamente.`,
      confirmText: isBlock ? 'Bloquear' : 'Desbloquear',
      onConfirm: async () => {
        setCmdLoading(action);
        try {
          await api.sendCommand(token, {
            vehicle_id: vehicle.id,
            type: action,
            action,
            raw: vehicle.raw,
          });
          await fetchData(true);
        } finally {
          setCmdLoading(null);
        }
      },
    });
  };

  const handleAnchor = () => {
    if (!token || !vehicle || anchorLoading) return;
    setShowAnchorModal(true);
  };

  const handleActivateAnchor = async (radius: number) => {
    if (!token || !vehicle) return;
    setCmdLoading('anchor');
    try {
      const res = await api.setAnchor(token, {
        vehicle_id: vehicle.id,
        action: 'on',
        radius_m: radius,
      });
      if (res.active) {
        setAnchor({
          active: true,
          radius_m: res.radius_m || radius,
          lat: res.lat ?? vehicle.latitude ?? vehicle.position?.lat,
          lng: res.lng ?? vehicle.longitude ?? vehicle.position?.lng,
        });
        setShowAnchorModal(false);
      }
    } catch (err: any) {
      const rawMsg = String(err?.message ?? '');
      const friendlyMsg = rawMsg.toLowerCase().includes('row-level security')
        ? 'Sua conta não possui permissão no servidor para alterar a âncora deste veículo.'
        : rawMsg || 'Não foi possível configurar a âncora.';
      Alert.alert('Erro ao configurar âncora', friendlyMsg);
    } finally {
      setCmdLoading(null);
    }
  };

  const handleDeactivateAnchor = async () => {
    if (!token || !vehicle) return;
    setCmdLoading('anchor');
    try {
      const res = await api.setAnchor(token, {
        vehicle_id: vehicle.id,
        action: 'off',
      });
      if (res.active === false) {
        setAnchor((prev) => ({
          ...prev,
          active: false,
        }));
        setShowAnchorModal(false);
      }
    } catch (err: any) {
      const rawMsg = String(err?.message ?? '');
      const friendlyMsg = rawMsg.toLowerCase().includes('row-level security')
        ? 'Sua conta não possui permissão no servidor para alterar a âncora deste veículo.'
        : rawMsg || 'Não foi possível desativar a âncora.';
      Alert.alert('Erro ao desativar âncora', friendlyMsg);
    } finally {
      setCmdLoading(null);
    }
  };

  if (loading) {
    return (
      <View style={styles.loadingCenter}>
        <ActivityIndicator size="large" color={COLORS.primary} />
        <Text style={styles.loadingText}>Carregando dados do veículo...</Text>
      </View>
    );
  }

  if (error || !vehicle) {
    return (
      <View style={styles.loadingCenter}>
        <Text style={styles.errorText}>{error ?? 'Veículo não encontrado.'}</Text>
        <TouchableOpacity style={styles.retryBtn} onPress={() => fetchData()}>
          <Text style={styles.retryBtnText}>Tentar novamente</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const { status: s } = vehicle;

  return (
    <View style={styles.container}>
      <StatusBar style={mapStyle === Mapbox.StyleURL.SatelliteStreet ? 'light' : 'dark'} />
      {/* ─── Mapa ocupa 100% da tela (position absolute, atrás de tudo) ─── */}
      <View style={StyleSheet.absoluteFillObject}>
        <MapErrorBoundary onReset={() => fetchData(true)}>
          <MapContent
            vehicle={vehicle}
            anchor={anchor}
            mapStyle={mapStyle}
            isFollowing={isFollowing}
            onUserInteracted={handleUserInteracted}
            cameraRef={cameraRef}
            currentCoordsRef={currentCoordsRef}
            token={token}
            vehicleIconType={getIcon(vehicle.id)}
          />
        </MapErrorBoundary>

        {/* Badge âncora sobre o mapa */}
        {anchor.active && (
          <View style={styles.anchorMapBadge}>
            <Text style={styles.anchorMapBadgeText}>
              Raio {formatAnchorRadius(anchor.radius_m)}
            </Text>
          </View>
        )}
      </View>

      {/* Botão Voltar (sobre o mapa, topo seguro) */}
      <TouchableOpacity
        style={[styles.backBtn, { top: Math.max(insets.top, 16) + 8 }]}
        activeOpacity={0.85}
        onPress={() => router.back()}
      >
        <ChevronLeft size={22} color={COLORS.black} />
      </TouchableOpacity>

      {/* Controles do mapa (sobre o mapa, topo seguro) */}
      <View style={[styles.mapControls, { top: Math.max(insets.top, 16) + 8 }]}>
        <TouchableOpacity
          style={styles.mapControlBtn}
          activeOpacity={0.85}
          onPress={toggleMapStyle}
        >
          <Layers
            size={18}
            color={mapStyle === Mapbox.StyleURL.SatelliteStreet ? COLORS.primary : COLORS.black}
          />
        </TouchableOpacity>

        {!isFollowing && (
          <TouchableOpacity
            style={[styles.mapControlBtn, styles.recenterBtn]}
            activeOpacity={0.85}
            onPress={handleCenter}
          >
            <Crosshair size={18} color={COLORS.onPrimary} />
          </TouchableOpacity>
        )}
      </View>

      {/* ─── Bottom Sheet arrastável (3 posições: peek/mid/open) ─── */}
      <Animated.View
        style={[
          styles.sheet,
          {
            height: SHEET_FULL_H,
            transform: [{ translateY: sheetTranslateY }],
          },
        ]}
      >
        {/* Handle arrastável */}
        <View {...panResponder.panHandlers} style={styles.sheetHandleArea}>
          <View style={styles.sheetHandle} />
        </View>

        {/* ── Conteúdo fixo (sempre visível no peek) ── */}
        <View style={[styles.peekContent, { paddingBottom: 16 + insets.bottom }]}>
          {/* Linha 1: foto pequena + placa + modelo */}
          <View style={styles.peekHeader}>
            <VehiclePhotoBox
              vehicle={vehicle}
              token={token}
              containerStyle={styles.peekImg}
              iconSize={20}
              compact
              onMediaUpdated={(_vehicleId, media: VehicleMediaResponse) =>
                setVehicle((prev) =>
                  prev
                    ? {
                        ...prev,
                        image_url: media.image_url,
                        image_source: media.image_source,
                        has_custom_photo: media.has_custom_photo,
                        image_updated_at: media.image_updated_at,
                        image_expires_at: media.image_expires_at,
                        image_attribution: media.image_attribution,
                      }
                    : prev
                )
              }
            />
            <TouchableOpacity
              style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 }}
              activeOpacity={0.75}
              onPress={() => router.push(`/vehicle/${vehicle.id}/history`)}
            >
              <View style={styles.peekVehInfo}>
                <Text style={styles.peekPlate} numberOfLines={1}>{vehicle.plate}</Text>
                <Text style={styles.peekModel} numberOfLines={1}>
                  {vehicle.model}{vehicle.client_name ? ` · ${vehicle.client_name}` : ''}
                </Text>
              </View>
              <ChevronRight size={16} color="#9CA3AF" />
            </TouchableOpacity>
          </View>

          {/* Linha 2: Sinal / Bateria / Ignição */}
          <View style={styles.statsRow}>
            <View style={styles.statCard}>
              <Signal size={18} color={signalColor(s.gsm_level)} />
              <Text style={styles.statLabel} numberOfLines={1} maxFontSizeMultiplier={FONT_SCALE.compact}>
                Sinal
              </Text>
              <Text style={styles.statValue} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} maxFontSizeMultiplier={FONT_SCALE.compact}>
                {s.gsm_label || signalLabel(s.gsm_level)}
              </Text>
            </View>
            <View style={styles.statCard}>
              <BatteryFull size={18} color={s.battery_percent > 30 ? '#10B981' : '#EF4444'} />
              <Text style={styles.statLabel} numberOfLines={1} maxFontSizeMultiplier={FONT_SCALE.compact}>
                Bateria
              </Text>
              <Text style={styles.statValue} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} maxFontSizeMultiplier={FONT_SCALE.compact}>
                {s.battery_percent}%
              </Text>
            </View>
            <View style={styles.statCard}>
              {s.power_connected ? (
                <PlugZap size={18} color="#F59E0B" />
              ) : (
                <Power size={18} color="#6B7280" />
              )}
              <Text style={styles.statLabel} numberOfLines={1} maxFontSizeMultiplier={FONT_SCALE.compact}>
                Ignição
              </Text>
              <Text style={styles.statValue} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} maxFontSizeMultiplier={FONT_SCALE.compact}>
                {s.ignition ? 'Ligada' : 'Desligada'}
              </Text>
            </View>
          </View>

          {/* Linha 3: Bloquear / Desbloquear / Âncora */}
          <View style={styles.actionsRow}>
            <TouchableOpacity
              style={[styles.cmdBtn, styles.blockBtn, cmdLoading === 'block' && { opacity: 0.7 }]}
              activeOpacity={0.85}
              onPress={() => handleCommand('block')}
              disabled={cmdLoading !== null}
            >
              {cmdLoading === 'block' ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <>
                  <Lock size={16} color="#FFFFFF" />
                  <Text style={styles.blockBtnText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} maxFontSizeMultiplier={FONT_SCALE.compact}>
                    Bloquear
                  </Text>
                </>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.cmdBtn, styles.unblockBtn, cmdLoading === 'unblock' && { opacity: 0.7 }]}
              activeOpacity={0.85}
              onPress={() => handleCommand('unblock')}
              disabled={cmdLoading !== null}
            >
              {cmdLoading === 'unblock' ? (
                <ActivityIndicator size="small" color={COLORS.black} />
              ) : (
                <>
                  <Unlock size={16} color={COLORS.black} />
                  <Text style={styles.unblockBtnText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} maxFontSizeMultiplier={FONT_SCALE.compact}>
                    Desbloquear
                  </Text>
                </>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.cmdBtn,
                anchor.active ? styles.anchorBtnActive : styles.anchorBtn,
                (cmdLoading === 'anchor' || anchorLoading) && { opacity: 0.7 },
              ]}
              activeOpacity={0.85}
              onPress={handleAnchor}
              disabled={cmdLoading !== null || anchorLoading}
            >
              {cmdLoading === 'anchor' || anchorLoading ? (
                <ActivityIndicator size="small" color={anchor.active ? COLORS.primaryDark : COLORS.onPrimary} />
              ) : (
                <>
                  <Anchor size={16} color={anchor.active ? COLORS.primaryDark : COLORS.onPrimary} />
                  <Text
                    style={[styles.anchorBtnText, anchor.active && { color: COLORS.primaryDark }]}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.75}
                    maxFontSizeMultiplier={FONT_SCALE.compact}
                  >
                    Âncora
                  </Text>
                </>
              )}
            </TouchableOpacity>
          </View>

          {/* Linha 4: Compartilhar / Ver a rua */}
          <View style={styles.actionsRow}>
            <TouchableOpacity
              style={[styles.cmdBtn, styles.secondaryCmdBtn]}
              activeOpacity={0.85}
              onPress={() => setShowShareModal(true)}
            >
              <Share2 size={16} color={COLORS.black} />
              <Text
                style={styles.secondaryBtnText}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.75}
                maxFontSizeMultiplier={FONT_SCALE.compact}
              >
                Compartilhar
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.cmdBtn, styles.secondaryCmdBtn]}
              activeOpacity={0.85}
              onPress={handleStreetView}
            >
              <Compass size={16} color={COLORS.black} />
              <Text
                style={styles.secondaryBtnText}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.75}
                maxFontSizeMultiplier={FONT_SCALE.compact}
              >
                Ver a rua
              </Text>
            </TouchableOpacity>
          </View>

          {/* Linha 5: Testar rastreador */}
          <View style={styles.actionsRow}>
            <TouchableOpacity
              style={[styles.cmdBtn, styles.secondaryCmdBtn]}
              activeOpacity={0.85}
              onPress={() =>
                router.push(`/tracker-test?vehicleId=${encodeURIComponent(String(vehicle.id))}&manual=1`)
              }
            >
              <ShieldCheck size={16} color={COLORS.primary} />
              <Text
                style={styles.secondaryBtnText}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.75}
                maxFontSizeMultiplier={FONT_SCALE.compact}
              >
                Testar rastreador
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* ── Conteúdo extra (visível apenas quando mid/open) ── */}
        <ScrollView
          contentContainerStyle={[
            styles.sheetScroll,
            { paddingBottom: Math.max(insets.bottom + 16, 32) },
          ]}
          showsVerticalScrollIndicator={false}
        >
          {/* Motorista e Locação */}
          {(vehicle.current_driver || vehicle.current_rental) && (
            <View style={styles.metaWrap}>
              {vehicle.current_driver && (
                <View style={styles.metaRow}>
                  <User size={14} color="#4B5563" />
                  <Text style={styles.driverText} numberOfLines={1}>
                    {vehicle.current_driver.formatted}
                  </Text>
                </View>
              )}
              {vehicle.current_rental && (
                <View style={[styles.metaRow, vehicle.current_rental.late && styles.metaRowLate]}>
                  <KeyRound size={14} color={vehicle.current_rental.late ? '#DC2626' : '#4B5563'} />
                  <Text
                    style={[styles.rentalText, vehicle.current_rental.late && styles.rentalTextLate]}
                    numberOfLines={1}
                  >
                    {vehicle.current_rental.formatted}
                  </Text>
                </View>
              )}
            </View>
          )}

          {/* Faixa âncora ativa */}
          {anchor.active && (
            <TouchableOpacity
              style={styles.anchorBanner}
              activeOpacity={0.8}
              onPress={handleAnchor}
            >
              <View style={styles.anchorIconWrap}>
                <Anchor size={18} color={COLORS.primaryDark} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.anchorBannerTitle}>Âncora ativa</Text>
                <Text style={styles.anchorBannerSub}>
                  bloqueia ao sair de {anchor.radius_m} m
                </Text>
              </View>
              <ChevronRight size={16} color={COLORS.primaryDark} />
            </TouchableOpacity>
          )}
        </ScrollView>
      </Animated.View>

      <ConfirmDialog
        visible={confirmDialog.visible}
        type={confirmDialog.type}
        title={confirmDialog.title}
        description={confirmDialog.description}
        confirmText={confirmDialog.confirmText}
        onConfirm={confirmDialog.onConfirm}
        onCancel={() =>
          setConfirmDialog((prev) => ({ ...prev, visible: false }))
        }
      />

      <ShareModal
        visible={showShareModal}
        onClose={() => setShowShareModal(false)}
        vehicleId={vehicle.id}
        vehiclePlate={vehicle.plate}
        vehicleModel={vehicle.model}
        token={token}
      />

      <AnchorModal
        visible={showAnchorModal}
        onClose={() => setShowAnchorModal(false)}
        vehiclePlate={vehicle.plate}
        vehicleModel={vehicle.model}
        isActive={anchor.active}
        currentRadius={anchor.radius_m || 50}
        loading={cmdLoading === 'anchor'}
        onActivate={handleActivateAnchor}
        onDeactivate={handleDeactivateAnchor}
      />
    </View>
  );
}

const mapStyles = StyleSheet.create({
  waitingContainer: {
    flex: 1,
    backgroundColor: '#E5E7EB',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  waitingTitle: {
    fontFamily: FONTS.bold,
    fontSize: 16,
    color: COLORS.black,
    marginBottom: 4,
  },
  waitingSubtitle: {
    fontFamily: FONTS.regular,
    fontSize: 13,
    color: '#6B7280',
    textAlign: 'center',
  },
});

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.black,
  },
  loadingCenter: {
    flex: 1,
    backgroundColor: COLORS.background,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  loadingText: {
    fontFamily: FONTS.medium,
    fontSize: 14,
    color: '#6B7280',
    marginTop: 12,
  },
  errorText: {
    fontFamily: FONTS.semiBold,
    fontSize: 15,
    color: '#EF4444',
    textAlign: 'center',
    marginBottom: 16,
  },
  retryBtn: {
    backgroundColor: COLORS.primary,
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 24,
  },
  retryBtnText: {
    fontFamily: FONTS.bold,
    fontSize: 14,
    color: COLORS.onPrimary,
  },
  mapContainer: {
    position: 'relative',
    width: '100%',
    backgroundColor: '#1F2937',
  },
  backBtn: {
    position: 'absolute',
    left: 16,
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 4,
    zIndex: 20,
  },
  mapControls: {
    position: 'absolute',
    right: 16,
    gap: 8,
    zIndex: 20,
  },
  mapControlBtn: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 4,
  },
  recenterBtn: {
    backgroundColor: COLORS.primary,
  },
  anchorMapBadge: {
    position: 'absolute',
    top: 54,
    alignSelf: 'center',
    backgroundColor: COLORS.primary,
    borderRadius: 20,
    paddingVertical: 5,
    paddingHorizontal: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 4,
    zIndex: 10,
  },
  anchorMapBadgeText: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    color: COLORS.onPrimary,
  },
  sheet: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: COLORS.background,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    overflow: 'hidden',
    zIndex: 30,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.12,
    shadowRadius: 12,
    elevation: 16,
  },
  sheetHandleArea: {
    paddingVertical: 10,
    alignItems: 'center',
  },
  sheetHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#D1D5DB',
    alignSelf: 'center',
  },
  // ── Conteúdo fixo do peek (sempre visível) ──
  peekContent: {
    paddingHorizontal: 16,
    gap: 10,
  },
  peekHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  peekImg: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: '#F3F4F6',
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
    flexShrink: 0,
  },
  peekVehInfo: {
    flex: 1,
  },
  peekPlate: {
    fontFamily: FONTS.bold,
    fontSize: 15,
    color: COLORS.black,
    letterSpacing: 0.4,
  },
  peekModel: {
    fontFamily: FONTS.regular,
    fontSize: 12,
    color: '#6B7280',
    marginTop: 1,
  },
  sheetScroll: {
    paddingHorizontal: 20,
    paddingTop: 8,
    gap: 16,
  },
  vehicleHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 16,
    gap: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  vehImg: {
    width: 64,
    height: 64,
    borderRadius: 16,
    backgroundColor: '#F3F4F6',
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
  },
  vehInfo: {
    flex: 1,
  },
  vehPlate: {
    fontFamily: FONTS.bold,
    fontSize: 18,
    color: COLORS.black,
    letterSpacing: 0.5,
  },
  vehModel: {
    fontFamily: FONTS.regular,
    fontSize: 13,
    color: '#6B7280',
    marginTop: 2,
  },
  metaWrap: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    paddingVertical: 10,
    paddingHorizontal: 14,
    gap: 6,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 1,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  metaRowLate: {
    backgroundColor: '#FEE2E2',
    marginHorizontal: -8,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  driverText: {
    fontFamily: FONTS.medium,
    fontSize: 13,
    color: '#374151',
    flex: 1,
  },
  rentalText: {
    fontFamily: FONTS.medium,
    fontSize: 13,
    color: '#374151',
    flex: 1,
  },
  rentalTextLate: {
    color: '#DC2626',
    fontFamily: FONTS.bold,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  statCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    paddingVertical: 10,
    paddingHorizontal: 8,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    maxHeight: 64,
    minHeight: 56,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  statLabel: {
    fontFamily: FONTS.regular,
    fontSize: 11,
    color: '#6B7280',
  },
  statValue: {
    fontFamily: FONTS.bold,
    fontSize: 13,
    color: COLORS.black,
    textAlign: 'center',
  },
  anchorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.primaryTint,
    borderRadius: 20,
    paddingVertical: 12,
    paddingHorizontal: 16,
    gap: 12,
    borderWidth: 1,
    borderColor: COLORS.primaryBorder,
  },
  anchorIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: COLORS.primaryLight,
    justifyContent: 'center',
    alignItems: 'center',
  },
  anchorBannerTitle: {
    fontFamily: FONTS.bold,
    fontSize: 14,
    color: COLORS.primaryDark,
  },
  anchorBannerSub: {
    fontFamily: FONTS.regular,
    fontSize: 12,
    color: COLORS.primary,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  cmdBtn: {
    flex: 1,
    height: 44,
    borderRadius: 14,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 6,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
    elevation: 2,
  },
  blockBtn: {
    backgroundColor: '#DC2626',
  },
  blockBtnText: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    color: '#FFFFFF',
  },
  unblockBtn: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#E5E7EB',
  },
  unblockBtnText: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    color: COLORS.black,
  },
  anchorBtn: {
    backgroundColor: COLORS.primary,
  },
  anchorBtnActive: {
    backgroundColor: COLORS.primaryLight,
    borderWidth: 1.5,
    borderColor: COLORS.primary,
  },
  anchorBtnText: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    color: COLORS.onPrimary,
  },
  secondaryCmdBtn: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#E5E7EB',
  },
  secondaryBtnText: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    color: COLORS.black,
  },
});
