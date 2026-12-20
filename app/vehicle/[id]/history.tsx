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
  FlatList,
  Dimensions,
  Modal,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import Mapbox from '@rnmapbox/maps';
import {
  ChevronLeft,
  Play,
  Pause,
  RotateCcw,
  Calendar,
  AlertCircle,
  Navigation,
  Car,
} from 'lucide-react-native';
import { COLORS, FONTS, SIZES } from '../../../constants/theme';
import { useAuth } from '../../../contexts/AuthContext';
import { useVehicleIcons, VehicleTypeIcon } from '../../../contexts/VehicleIconContext';
import { api, HistoryPoint, HistoryEvent, Vehicle } from '../../../services/api';
import { formatSaoPauloTime, formatSaoPauloDate } from '../../../utils/date';
import { MapErrorBoundary } from '../../../components/MapErrorBoundary';

const { height: SCREEN_HEIGHT } = Dimensions.get('window');
const MAP_HEIGHT = SCREEN_HEIGHT * 0.42;

// ─── Helpers Matemáticos ──────────────────────────────────────────────

function haversineDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371;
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

function formatDurationSec(totalSec: number): string {
  if (totalSec < 60) return `${Math.max(0, Math.floor(totalSec))}s`;
  const min = Math.floor(totalSec / 60);
  if (min < 60) return `${min} min`;
  const hr = Math.floor(min / 60);
  const remMin = min % 60;
  return `${hr}h ${remMin > 0 ? `${remMin}m` : ''}`;
}

function getSaoPauloIsoString(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const spDateStr = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(date);

  const parts = spDateStr.match(/(\d+)\/(\d+)\/(\d+),\s+(\d+):(\d+):(\d+)/);
  if (!parts) {
    return date.toISOString().replace('Z', '-03:00');
  }
  const [, m, d, y, h, min, s] = parts;
  return `${y}-${pad(+m)}-${pad(+d)}T${pad(+h)}:${pad(+min)}:${pad(+s)}-03:00`;
}

type PeriodFilter = 'today' | 'yesterday' | '7days' | 'custom';

interface TimelineEvent {
  id: string;
  type: string;
  title: string;
  time: string;
  duration?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  address?: string | null;
}

export default function HistoryScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { token } = useAuth();
  const { getIcon } = useVehicleIcons();

  const [vehicle, setVehicle] = useState<Vehicle | null>(null);
  const [points, setPoints] = useState<HistoryPoint[]>([]);
  const [rawEvents, setRawEvents] = useState<HistoryEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [period, setPeriod] = useState<PeriodFilter>('today');
  const [selectedCustomDate, setSelectedCustomDate] = useState<Date>(new Date());
  const [customDateModalOpen, setCustomDateModalOpen] = useState(false);

  // Reprodução
  const [isPlaying, setIsPlaying] = useState(false);
  const [playIndex, setPlayIndex] = useState(0);
  const [playSpeed, setPlaySpeed] = useState<1 | 4 | 8>(1);
  const playTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const cameraRef = useRef<Mapbox.Camera>(null);

  // ── Busca info básica do veículo ───────────────────────────────────────
  useEffect(() => {
    if (!token || !id) return;
    api.getVehicle(token, id).then(setVehicle).catch(() => {});
  }, [token, id]);

  // ── Calcula intervalo 'from' e 'to' em ISO America/Sao_Paulo ───────────
  const { fromIso, toIso } = useMemo(() => {
    const now = new Date();
    let start = new Date();
    let end = new Date();

    if (period === 'today') {
      start.setHours(0, 0, 0, 0);
      end.setHours(23, 59, 59, 999);
    } else if (period === 'yesterday') {
      start.setDate(start.getDate() - 1);
      start.setHours(0, 0, 0, 0);
      end.setDate(end.getDate() - 1);
      end.setHours(23, 59, 59, 999);
    } else if (period === '7days') {
      start.setDate(start.getDate() - 6);
      start.setHours(0, 0, 0, 0);
      end.setHours(23, 59, 59, 999);
    } else {
      const cStart = new Date(selectedCustomDate);
      cStart.setHours(0, 0, 0, 0);
      const cEnd = new Date(selectedCustomDate);
      cEnd.setHours(23, 59, 59, 999);
      return {
        fromIso: getSaoPauloIsoString(cStart),
        toIso: getSaoPauloIsoString(cEnd),
      };
    }

    return {
      fromIso: getSaoPauloIsoString(start),
      toIso: getSaoPauloIsoString(end),
    };
  }, [period, selectedCustomDate]);

  // ── Busca histórico ───────────────────────────────────────────────────
  const fetchHistory = useCallback(async () => {
    if (!token || !id) return;
    setLoading(true);
    setError(null);
    setIsPlaying(false);
    setPlayIndex(0);

    try {
      const historyData = await api.getHistory(token, id, fromIso, toIso);
      const sorted = [...historyData.points].sort(
        (a, b) =>
          new Date(a.recorded_at).getTime() - new Date(b.recorded_at).getTime()
      );
      setPoints(sorted);
      setRawEvents(historyData.events);
    } catch (err: any) {
      setError(err.message || 'Erro ao carregar histórico.');
    } finally {
      setLoading(false);
    }
  }, [token, id, fromIso, toIso]);

  useEffect(() => {
    fetchHistory();
  }, [fetchHistory]);

  // ── Coordenadas Válidas ───────────────────────────────────────────────
  const validPoints = useMemo(() => {
    return points.filter(
      (p) =>
        typeof p.latitude === 'number' &&
        typeof p.longitude === 'number' &&
        p.latitude !== 0 &&
        p.longitude !== 0 &&
        !isNaN(p.latitude) &&
        !isNaN(p.longitude)
    );
  }, [points]);

  // ── Bounding Box ──────────────────────────────────────────────────────
  const bounds = useMemo(() => {
    if (validPoints.length === 0) return null;
    let minLat = validPoints[0].latitude;
    let maxLat = validPoints[0].latitude;
    let minLng = validPoints[0].longitude;
    let maxLng = validPoints[0].longitude;

    for (const p of validPoints) {
      if (p.latitude < minLat) minLat = p.latitude;
      if (p.latitude > maxLat) maxLat = p.latitude;
      if (p.longitude < minLng) minLng = p.longitude;
      if (p.longitude > maxLng) maxLng = p.longitude;
    }

    if (minLat === maxLat) {
      minLat -= 0.005;
      maxLat += 0.005;
    }
    if (minLng === maxLng) {
      minLng -= 0.005;
      maxLng += 0.005;
    }

    return {
      ne: [maxLng, maxLat] as [number, number],
      sw: [minLng, minLat] as [number, number],
      paddingTop: 50,
      paddingBottom: 50,
      paddingLeft: 50,
      paddingRight: 50,
    };
  }, [validPoints]);

  // ── Route GeoJSON ─────────────────────────────────────────────────────
  const routeGeoJSON = useMemo(() => {
    if (validPoints.length < 2) return null;
    return {
      type: 'Feature' as const,
      geometry: {
        type: 'LineString' as const,
        coordinates: validPoints.map((p) => [p.longitude, p.latitude]),
      },
      properties: {},
    };
  }, [validPoints]);

  // ── Estatísticas Calculadas ───────────────────────────────────────────
  const stats = useMemo(() => {
    if (validPoints.length < 2) {
      return {
        totalKm: 0,
        maxSpeed: validPoints[0]?.speed_kmh ?? 0,
        stopCount: 0,
        movingSec: 0,
      };
    }

    let totalKm = 0;
    let maxSpeed = 0;
    let movingSec = 0;
    let stopCount = 0;
    let currentStopDuration = 0;

    for (let i = 0; i < validPoints.length; i++) {
      const p = validPoints[i];
      if (p.speed_kmh > maxSpeed) maxSpeed = p.speed_kmh;

      if (i > 0) {
        const prev = validPoints[i - 1];
        const dist = haversineDistanceKm(
          prev.latitude,
          prev.longitude,
          p.latitude,
          p.longitude
        );
        totalKm += dist;

        const timeDiffSec =
          (new Date(p.recorded_at).getTime() -
            new Date(prev.recorded_at).getTime()) /
          1000;

        if (timeDiffSec > 0 && timeDiffSec < 3600) {
          if (p.speed_kmh > 2 || p.ignition) {
            movingSec += timeDiffSec;
            if (currentStopDuration >= 300) {
              stopCount++;
            }
            currentStopDuration = 0;
          } else {
            currentStopDuration += timeDiffSec;
          }
        }
      }
    }

    if (currentStopDuration >= 300) {
      stopCount++;
    }

    const finalStopCount =
      rawEvents.length > 0
        ? rawEvents.filter((e) => e.type === 'stop').length
        : stopCount;

    return {
      totalKm: Math.round(totalKm * 10) / 10,
      maxSpeed: Math.round(maxSpeed),
      stopCount: finalStopCount,
      movingSec,
    };
  }, [validPoints, rawEvents]);

  // ── Linha do Tempo de Eventos (via GET /history events) ───────────────
  const timelineEvents = useMemo((): TimelineEvent[] => {
    if (rawEvents && rawEvents.length > 0) {
      return rawEvents.map((e) => ({
        id: e.id,
        type: e.type,
        title: e.title,
        time: formatSaoPauloTime(e.at),
        duration: e.duration_sec > 0 ? formatDurationSec(e.duration_sec) : null,
        latitude: e.latitude,
        longitude: e.longitude,
        address: e.address,
      }));
    }

    if (validPoints.length === 0) return [];
    if (validPoints.length === 1) {
      return [
        {
          id: 'single',
          type: 'start',
          title: 'Posição registrada',
          time: formatSaoPauloTime(validPoints[0].recorded_at),
          latitude: validPoints[0].latitude,
          longitude: validPoints[0].longitude,
          address: validPoints[0].address ?? null,
        },
      ];
    }

    const events: TimelineEvent[] = [];

    // Saída
    events.push({
      id: 'dep-0',
      type: 'start',
      title: 'Saída',
      time: formatSaoPauloTime(validPoints[0].recorded_at),
      latitude: validPoints[0].latitude,
      longitude: validPoints[0].longitude,
      address: validPoints[0].address ?? null,
    });

    // Chegada
    const last = validPoints[validPoints.length - 1];
    events.push({
      id: 'arr-last',
      type: 'end',
      title: 'Chegada',
      time: formatSaoPauloTime(last.recorded_at),
      latitude: last.latitude,
      longitude: last.longitude,
      address: last.address ?? null,
    });

    return events;
  }, [rawEvents, validPoints]);

  // ── Reprodução ────────────────────────────────────────────────────────
  useEffect(() => {
    if (!isPlaying) {
      if (playTimerRef.current) clearInterval(playTimerRef.current);
      return;
    }

    const intervalMs = Math.max(100, Math.floor(1000 / playSpeed));

    playTimerRef.current = setInterval(() => {
      setPlayIndex((prev) => {
        const next = prev + 1;
        if (next >= validPoints.length) {
          setIsPlaying(false);
          return 0;
        }
        return next;
      });
    }, intervalMs);

    return () => {
      if (playTimerRef.current) clearInterval(playTimerRef.current);
    };
  }, [isPlaying, playSpeed, validPoints.length]);

  const togglePlay = () => {
    if (validPoints.length === 0) return;
    if (isPlaying) {
      setIsPlaying(false);
    } else {
      if (playIndex >= validPoints.length - 1) {
        setPlayIndex(0);
      }
      setIsPlaying(true);
    }
  };

  const cyclePlaySpeed = () => {
    setPlaySpeed((prev) => (prev === 1 ? 4 : prev === 4 ? 8 : 1));
  };

  const focusPoint = (lat: number, lng: number) => {
    cameraRef.current?.setCamera({
      centerCoordinate: [lng, lat],
      zoomLevel: 15,
      animationDuration: 500,
    });
  };

  const startPoint = validPoints[0];
  const endPoint =
    validPoints.length > 1 ? validPoints[validPoints.length - 1] : null;

  const recentDays = useMemo(() => {
    const days: Date[] = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      days.push(d);
    }
    return days;
  }, []);

  return (
    <View style={styles.container}>
      {/* ─── Header Preto ─── */}
      <View
        style={[
          styles.header,
          { paddingTop: Math.max(insets.top, 16) + 8 },
        ]}
      >
        <View style={styles.headerTop}>
          <TouchableOpacity
            style={styles.backButton}
            onPress={() => router.back()}
            activeOpacity={0.8}
          >
            <ChevronLeft size={22} color={COLORS.textWhite} />
          </TouchableOpacity>

          <Text style={styles.headerTitle} numberOfLines={1}>
            Histórico · {vehicle?.plate || 'Veículo'}
          </Text>

          <View style={{ width: 40 }} />
        </View>

        {/* Chips de Período */}
        <View style={styles.chipsRow}>
          <TouchableOpacity
            style={[
              styles.chip,
              period === 'today' && styles.chipActive,
            ]}
            onPress={() => setPeriod('today')}
            activeOpacity={0.8}
          >
            <Text
              style={[
                styles.chipText,
                period === 'today' && styles.chipTextActive,
              ]}
            >
              Hoje
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.chip,
              period === 'yesterday' && styles.chipActive,
            ]}
            onPress={() => setPeriod('yesterday')}
            activeOpacity={0.8}
          >
            <Text
              style={[
                styles.chipText,
                period === 'yesterday' && styles.chipTextActive,
              ]}
            >
              Ontem
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.chip,
              period === '7days' && styles.chipActive,
            ]}
            onPress={() => setPeriod('7days')}
            activeOpacity={0.8}
          >
            <Text
              style={[
                styles.chipText,
                period === '7days' && styles.chipTextActive,
              ]}
            >
              7 dias
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.chip,
              period === 'custom' && styles.chipActive,
            ]}
            onPress={() => setCustomDateModalOpen(true)}
            activeOpacity={0.8}
          >
            <Calendar
              size={13}
              color={period === 'custom' ? COLORS.onPrimary : '#9CA3AF'}
            />
            <Text
              style={[
                styles.chipText,
                period === 'custom' && styles.chipTextActive,
              ]}
            >
              {period === 'custom'
                ? formatSaoPauloDate(selectedCustomDate.toISOString())
                : 'Escolher data'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* ─── Mapa ─── */}
      <View style={{ height: MAP_HEIGHT, backgroundColor: '#E5E7EB' }}>
        {validPoints.length > 0 ? (
          <MapErrorBoundary onReset={fetchHistory}>
            <Mapbox.MapView
              style={StyleSheet.absoluteFillObject}
              styleURL={Mapbox.StyleURL.Street}
              logoEnabled
              attributionEnabled
              scaleBarEnabled={false}
            >
              <Mapbox.Camera
                ref={cameraRef}
                bounds={bounds ?? undefined}
                centerCoordinate={[validPoints[0].longitude, validPoints[0].latitude]}
                zoomLevel={14}
                animationDuration={0}
              />

              {/* Trajeto Vermelho 4px */}
              {routeGeoJSON && (
                <Mapbox.ShapeSource id="routeLineSource" shape={routeGeoJSON}>
                  <Mapbox.LineLayer
                    id="routeLineLayer"
                    style={{
                      lineColor: COLORS.primary,
                      lineWidth: 4,
                      lineCap: 'round',
                      lineJoin: 'round',
                    }}
                  />
                </Mapbox.ShapeSource>
              )}

              {/* Pino verde início */}
              {startPoint && (
                <Mapbox.PointAnnotation
                  id="start-pin"
                  coordinate={[startPoint.longitude, startPoint.latitude]}
                >
                  <View style={styles.pinWrapper}>
                    <View style={[styles.pinBubble, { backgroundColor: '#10B981' }]}>
                      <Text style={styles.pinBubbleText}>
                        Início {formatSaoPauloTime(startPoint.recorded_at)}
                      </Text>
                    </View>
                    <View style={[styles.pinArrow, { borderTopColor: '#10B981' }]} />
                  </View>
                </Mapbox.PointAnnotation>
              )}

              {/* Pino vermelho fim */}
              {endPoint && (
                <Mapbox.PointAnnotation
                  id="end-pin"
                  coordinate={[endPoint.longitude, endPoint.latitude]}
                >
                  <View style={styles.pinWrapper}>
                    <View style={[styles.pinBubble, { backgroundColor: '#EF4444' }]}>
                      <Text style={styles.pinBubbleText}>
                        Fim {formatSaoPauloTime(endPoint.recorded_at)}
                      </Text>
                    </View>
                    <View style={[styles.pinArrow, { borderTopColor: '#EF4444' }]} />
                  </View>
                </Mapbox.PointAnnotation>
              )}

              {/* Marcador do veículo em reprodução */}
              {validPoints[playIndex] && (
                <Mapbox.PointAnnotation
                  id="replay-marker"
                  coordinate={[
                    validPoints[playIndex].longitude,
                    validPoints[playIndex].latitude,
                  ]}
                >
                  <View style={styles.replayVehicleMarker}>
                    <VehicleTypeIcon
                      type={getIcon(vehicle?.id ?? id)}
                      size={16}
                      color={COLORS.onPrimary}
                    />
                  </View>
                </Mapbox.PointAnnotation>
              )}
            </Mapbox.MapView>
          </MapErrorBoundary>
        ) : (
          <View style={styles.mapPlaceholder}>
            {loading ? (
              <ActivityIndicator size="large" color={COLORS.primary} />
            ) : (
              <>
                <AlertCircle size={36} color="#9CA3AF" />
                <Text style={styles.mapPlaceholderText}>
                  Nenhum trajeto neste período
                </Text>
              </>
            )}
          </View>
        )}

        {/* Barra de Reprodução Flutuante sobre o mapa */}
        {validPoints.length > 1 && (
          <View style={styles.replayBar}>
            <TouchableOpacity
              style={styles.replayPlayBtn}
              onPress={togglePlay}
              activeOpacity={0.8}
            >
              {isPlaying ? (
                <Pause size={18} color={COLORS.onPrimary} />
              ) : (
                <Play size={18} color={COLORS.onPrimary} fill={COLORS.onPrimary} />
              )}
              <Text style={styles.replayPlayText}>
                {isPlaying ? 'Pausar' : 'Reproduzir trajeto'}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.replaySpeedBtn}
              onPress={cyclePlaySpeed}
              activeOpacity={0.7}
            >
              <Text style={styles.replaySpeedText}>{playSpeed}x</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.replayResetBtn}
              onPress={() => {
                setIsPlaying(false);
                setPlayIndex(0);
              }}
              activeOpacity={0.7}
            >
              <RotateCcw size={16} color="#6B7280" />
            </TouchableOpacity>
          </View>
        )}
      </View>

      {/* ─── Painel Inferior ─── */}
      <View style={styles.bottomPanel}>
        <View style={styles.panelHandle} />

        {/* Resumo Calculado */}
        <View style={styles.statsGrid}>
          <View style={styles.statBox}>
            <Text style={styles.statBoxNumber}>{stats.totalKm}</Text>
            <Text style={styles.statBoxLabel}>km rodados</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statBox}>
            <Text style={styles.statBoxNumber}>{stats.maxSpeed}</Text>
            <Text style={styles.statBoxLabel}>km/h máx</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statBox}>
            <Text style={styles.statBoxNumber}>{stats.stopCount}</Text>
            <Text style={styles.statBoxLabel}>paradas</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statBox}>
            <Text style={styles.statBoxNumber}>
              {formatDurationSec(stats.movingSec)}
            </Text>
            <Text style={styles.statBoxLabel}>em mov.</Text>
          </View>
        </View>

        {/* Linha do Tempo */}
        <Text style={styles.timelineSectionTitle}>Linha do tempo</Text>

        {loading ? (
          <View style={styles.centerContainer}>
            <ActivityIndicator size="small" color={COLORS.primary} />
            <Text style={styles.loadingLabel}>Buscando histórico...</Text>
          </View>
        ) : error ? (
          <View style={styles.centerContainer}>
            <AlertCircle size={32} color="#EF4444" />
            <Text style={styles.errorLabel}>{error}</Text>
            <TouchableOpacity style={styles.retryBtn} onPress={fetchHistory}>
              <Text style={styles.retryBtnText}>Tentar novamente</Text>
            </TouchableOpacity>
          </View>
        ) : validPoints.length === 0 ? (
          <View style={styles.centerContainer}>
            <Navigation size={44} color="#D1D5DB" />
            <Text style={styles.emptyTitle}>Nenhum trajeto neste período</Text>
            <Text style={styles.emptyDesc}>
              Não foram registradas posições com movimento para a data selecionada.
            </Text>
          </View>
        ) : (
          <FlatList
            data={timelineEvents}
            keyExtractor={(item) => item.id}
            contentContainerStyle={[
              styles.timelineList,
              { paddingBottom: SIZES.screenPaddingBottom + insets.bottom },
            ]}
            showsVerticalScrollIndicator={false}
            renderItem={({ item, index }) => {
              const isFirst = index === 0;
              const isLast = index === timelineEvents.length - 1;
              const isStop = item.type === 'stop';

              const dotColor = isFirst
                ? '#10B981'
                : isLast
                ? '#EF4444'
                : COLORS.orange;

              const hasCoords =
                typeof item.latitude === 'number' &&
                !isNaN(item.latitude) &&
                typeof item.longitude === 'number' &&
                !isNaN(item.longitude);

              return (
                <TouchableOpacity
                  style={styles.timelineItem}
                  activeOpacity={0.7}
                  onPress={() => {
                    if (hasCoords) {
                      focusPoint(item.latitude!, item.longitude!);
                    }
                  }}
                >
                  <View style={styles.timelineCol}>
                    <View
                      style={[
                        styles.timelineDot,
                        { backgroundColor: dotColor },
                      ]}
                    />
                    {!isLast && <View style={styles.timelineLine} />}
                  </View>

                  <View style={styles.timelineContent}>
                    <View style={styles.timelineHeaderRow}>
                      <Text style={styles.timelineTitle}>{item.title}</Text>
                      <Text style={styles.timelineTime}>{item.time}</Text>
                    </View>

                    {isStop && item.duration && (
                      <Text style={styles.timelineDuration}>
                        Duração parada: {item.duration}
                      </Text>
                    )}

                    {item.address ? (
                      <Text style={styles.timelineAddress} numberOfLines={2}>
                        {item.address}
                      </Text>
                    ) : hasCoords ? (
                      <Text style={styles.timelineCoords}>
                        {item.latitude!.toFixed(5)}, {item.longitude!.toFixed(5)}
                      </Text>
                    ) : null}
                  </View>
                </TouchableOpacity>
              );
            }}
          />
        )}
      </View>

      {/* ── Modal de Escolha de Data ── */}
      {customDateModalOpen && (
      <Modal
        visible
        transparent
        animationType="fade"
        onRequestClose={() => setCustomDateModalOpen(false)}
      >
        <TouchableOpacity
          style={styles.modalBackdrop}
          activeOpacity={1}
          onPress={() => setCustomDateModalOpen(false)}
        >
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Selecione um dia</Text>
            <Text style={styles.modalSubtitle}>Máximo de 7 dias atrás</Text>

            {recentDays.map((d) => {
              const iso = getSaoPauloIsoString(d);
              const label = formatSaoPauloDate(iso);
              const isSelected =
                selectedCustomDate.toDateString() === d.toDateString();

              return (
                <TouchableOpacity
                  key={label}
                  style={[
                    styles.modalDayItem,
                    isSelected && styles.modalDayItemSelected,
                  ]}
                  onPress={() => {
                    setSelectedCustomDate(d);
                    setPeriod('custom');
                    setCustomDateModalOpen(false);
                  }}
                  activeOpacity={0.8}
                >
                  <Text
                    style={[
                      styles.modalDayItemText,
                      isSelected && styles.modalDayItemTextSelected,
                    ]}
                  >
                    {label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </TouchableOpacity>
      </Modal>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  header: {
    backgroundColor: COLORS.black,
    paddingHorizontal: 20,
    paddingBottom: 16,
    zIndex: 10,
  },
  headerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.1)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitle: {
    fontFamily: FONTS.bold,
    fontSize: 18,
    color: COLORS.textWhite,
    textAlign: 'center',
    flex: 1,
  },
  chipsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(255,255,255,0.08)',
    paddingVertical: 7,
    paddingHorizontal: 13,
    borderRadius: 20,
  },
  chipActive: {
    backgroundColor: COLORS.primary,
  },
  chipText: {
    fontFamily: FONTS.medium,
    fontSize: 12,
    color: '#9CA3AF',
  },
  chipTextActive: {
    color: COLORS.onPrimary,
    fontFamily: FONTS.bold,
  },
  mapPlaceholder: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 10,
    padding: 20,
  },
  mapPlaceholderText: {
    fontFamily: FONTS.medium,
    fontSize: 14,
    color: '#6B7280',
    textAlign: 'center',
  },
  pinWrapper: {
    alignItems: 'center',
  },
  pinBubble: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3,
    elevation: 4,
  },
  pinBubbleText: {
    fontFamily: FONTS.bold,
    fontSize: 11,
    color: '#FFFFFF',
  },
  pinArrow: {
    width: 0,
    height: 0,
    borderLeftWidth: 5,
    borderRightWidth: 5,
    borderTopWidth: 6,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
  },
  replayVehicleMarker: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: COLORS.primary,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 3,
    elevation: 5,
  },
  replayBar: {
    position: 'absolute',
    bottom: 14,
    left: 20,
    right: 20,
    height: 48,
    backgroundColor: 'rgba(10,10,10,0.85)',
    borderRadius: 24,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    gap: 8,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 6,
  },
  replayPlayBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.primary,
    height: 36,
    borderRadius: 18,
    gap: 6,
    paddingHorizontal: 14,
  },
  replayPlayText: {
    fontFamily: FONTS.bold,
    fontSize: 13,
    color: COLORS.onPrimary,
  },
  replaySpeedBtn: {
    backgroundColor: 'rgba(255,255,255,0.15)',
    paddingHorizontal: 10,
    height: 32,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  replaySpeedText: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    color: COLORS.textWhite,
  },
  replayResetBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.1)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  bottomPanel: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    marginTop: -16,
    paddingTop: 8,
    paddingHorizontal: 20,
  },
  panelHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#E5E7EB',
    alignSelf: 'center',
    marginBottom: 12,
  },
  statsGrid: {
    flexDirection: 'row',
    backgroundColor: '#F9FAFB',
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 8,
    marginBottom: 16,
    alignItems: 'center',
  },
  statBox: {
    flex: 1,
    alignItems: 'center',
  },
  statDivider: {
    width: 1,
    height: 28,
    backgroundColor: '#E5E7EB',
  },
  statBoxNumber: {
    fontFamily: FONTS.bold,
    fontSize: 15,
    color: COLORS.black,
  },
  statBoxLabel: {
    fontFamily: FONTS.regular,
    fontSize: 11,
    color: '#6B7280',
    marginTop: 2,
  },
  timelineSectionTitle: {
    fontFamily: FONTS.bold,
    fontSize: 16,
    color: COLORS.black,
    marginBottom: 12,
  },
  timelineList: {
    paddingBottom: 20,
  },
  timelineItem: {
    flexDirection: 'row',
    gap: 12,
  },
  timelineCol: {
    alignItems: 'center',
    width: 16,
  },
  timelineDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    marginTop: 4,
  },
  timelineLine: {
    flex: 1,
    width: 2,
    backgroundColor: '#E5E7EB',
    marginVertical: 4,
  },
  timelineContent: {
    flex: 1,
    paddingBottom: 16,
  },
  timelineHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  timelineTitle: {
    fontFamily: FONTS.bold,
    fontSize: 14,
    color: COLORS.black,
  },
  timelineTime: {
    fontFamily: FONTS.medium,
    fontSize: 12,
    color: '#9CA3AF',
  },
  timelineDuration: {
    fontFamily: FONTS.medium,
    fontSize: 12,
    color: '#F59E0B',
    marginTop: 2,
  },
  timelineAddress: {
    fontFamily: FONTS.regular,
    fontSize: 12,
    color: '#6B7280',
    marginTop: 2,
    lineHeight: 16,
  },
  timelineCoords: {
    fontFamily: FONTS.regular,
    fontSize: 11,
    color: '#9CA3AF',
    marginTop: 2,
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 32,
    gap: 8,
  },
  loadingLabel: {
    fontFamily: FONTS.medium,
    fontSize: 13,
    color: '#6B7280',
    marginTop: 6,
  },
  errorLabel: {
    fontFamily: FONTS.medium,
    fontSize: 14,
    color: '#EF4444',
    textAlign: 'center',
    paddingHorizontal: 20,
  },
  retryBtn: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 12,
    marginTop: 8,
  },
  retryBtnText: {
    fontFamily: FONTS.bold,
    fontSize: 13,
    color: COLORS.onPrimary,
  },
  emptyTitle: {
    fontFamily: FONTS.bold,
    fontSize: 15,
    color: COLORS.black,
    marginTop: 8,
  },
  emptyDesc: {
    fontFamily: FONTS.regular,
    fontSize: 13,
    color: '#6B7280',
    textAlign: 'center',
    paddingHorizontal: 20,
    marginTop: 4,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  modalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 20,
    width: '100%',
    maxWidth: 320,
  },
  modalTitle: {
    fontFamily: FONTS.bold,
    fontSize: 16,
    color: COLORS.black,
    textAlign: 'center',
  },
  modalSubtitle: {
    fontFamily: FONTS.regular,
    fontSize: 12,
    color: '#6B7280',
    textAlign: 'center',
    marginTop: 2,
    marginBottom: 16,
  },
  modalDayItem: {
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 12,
    marginBottom: 6,
    backgroundColor: '#F9FAFB',
  },
  modalDayItemSelected: {
    backgroundColor: COLORS.primary,
  },
  modalDayItemText: {
    fontFamily: FONTS.medium,
    fontSize: 14,
    color: COLORS.black,
    textAlign: 'center',
  },
  modalDayItemTextSelected: {
    fontFamily: FONTS.bold,
    color: COLORS.onPrimary,
  },
});
