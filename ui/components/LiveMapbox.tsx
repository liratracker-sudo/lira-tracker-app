import React, { useMemo, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Mapbox from '@rnmapbox/maps';
import { MapErrorBoundary } from '../../components/MapErrorBoundary';
import {
  VEHICLE_TOP_IMAGES,
  getVehicleMapImageKey,
  normalizeVehicleIconType,
} from '../../contexts/VehicleIconContext';
import { AnchorInfo } from '../../services/api';
import { useTheme } from '../theme/ThemeContext';
import { MIN_TOUCH, Palette } from '../theme/theme';
import { Vehicle } from '../types';

function createGeoJSONCircle(center: [number, number], radiusInMeters: number, points = 64) {
  const [lng, lat] = center;
  const coords: [number, number][] = [];
  const distanceX = radiusInMeters / (111.32 * 1000 * Math.cos((lat * Math.PI) / 180));
  const distanceY = radiusInMeters / (110.574 * 1000);
  for (let i = 0; i < points; i++) {
    const theta = (i / points) * (2 * Math.PI);
    coords.push([lng + distanceX * Math.cos(theta), lat + distanceY * Math.sin(theta)]);
  }
  coords.push(coords[0]);
  return {
    type: 'Feature' as const,
    geometry: { type: 'Polygon' as const, coordinates: [coords] },
    properties: {},
  };
}

function googleStyleJson(satellite: boolean): string {
  const lyrs = satellite ? 'y' : 'm';
  return JSON.stringify({
    version: 8,
    glyphs: 'https://demotiles.maplibre.org/font/{fontstack}/{range}.pbf',
    sources: {
      google: {
        type: 'raster',
        tileSize: 256,
        maxzoom: 20,
        attribution: '© Google Maps',
        tiles: [
          `https://mt0.google.com/vt/lyrs=${lyrs}&hl=pt-BR&apistyle=s.t%3A2%7Cp.v%3Aoff&x={x}&y={y}&z={z}`,
          `https://mt1.google.com/vt/lyrs=${lyrs}&hl=pt-BR&apistyle=s.t%3A2%7Cp.v%3Aoff&x={x}&y={y}&z={z}`,
          `https://mt2.google.com/vt/lyrs=${lyrs}&hl=pt-BR&apistyle=s.t%3A2%7Cp.v%3Aoff&x={x}&y={y}&z={z}`,
          `https://mt3.google.com/vt/lyrs=${lyrs}&hl=pt-BR&apistyle=s.t%3A2%7Cp.v%3Aoff&x={x}&y={y}&z={z}`,
        ],
      },
    },
    layers: [{ id: 'google-tiles', type: 'raster', source: 'google' }],
  });
}

export interface LiveMapboxProps {
  vehicles: Vehicle[];
  height?: number;
  onSelect?: (v: Vehicle) => void;
  routeCoords?: Array<[number, number]>;
  anchor?: AnchorInfo | null;
  mapProvider?: 'mapbox' | 'google';
  focusVehicleId?: string | null;
}

export function LiveMapbox({
  vehicles,
  height = 320,
  onSelect,
  routeCoords,
  anchor,
  mapProvider = 'mapbox',
  focusVehicleId,
}: LiveMapboxProps) {
  const { colors, themeName } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [satellite, setSatellite] = useState(false);
  const [mapKey, setMapKey] = useState(0);
  const cameraRef = useRef<Mapbox.Camera>(null);

  const located = useMemo(
    () =>
      vehicles.filter(
        (v): v is Vehicle & { lat: number; lng: number } =>
          typeof v.lat === 'number' &&
          typeof v.lng === 'number' &&
          Number.isFinite(v.lat) &&
          Number.isFinite(v.lng) &&
          !(v.lat === 0 && v.lng === 0)
      ),
    [vehicles]
  );

  const focused = useMemo(() => {
    if (focusVehicleId) {
      return located.find((v) => v.id === focusVehicleId) ?? located[0] ?? null;
    }
    return located[0] ?? null;
  }, [located, focusVehicleId]);

  const vehiclesGeoJson = useMemo(
    () => ({
      type: 'FeatureCollection' as const,
      features: located.map((v) => {
        const iconType = normalizeVehicleIconType(v.mapIcon);
        return {
          type: 'Feature' as const,
          id: v.id,
          geometry: {
            type: 'Point' as const,
            coordinates: [v.lng, v.lat] as [number, number],
          },
          properties: {
            id: v.id,
            plate: v.plate || v.model,
            label: `${v.plate || v.model}${v.status === 'andando' ? ` · ${v.speedKmh} km/h` : ''}`,
            iconImage: getVehicleMapImageKey(iconType),
            bearing: v.status === 'andando' ? v.heading : 0,
            color:
              v.status === 'andando'
                ? '#0B9D58'
                : v.status === 'parado'
                  ? '#B77900'
                  : '#667085',
          },
        };
      }),
    }),
    [located]
  );

  const routeShape = useMemo(() => {
    if (!routeCoords || routeCoords.length < 2) return null;
    return {
      type: 'Feature' as const,
      geometry: { type: 'LineString' as const, coordinates: routeCoords },
      properties: {},
    };
  }, [routeCoords]);

  const anchorShape = useMemo(() => {
    if (!anchor?.active) return null;
    const lng = anchor.lng ?? focused?.lng ?? null;
    const lat = anchor.lat ?? focused?.lat ?? null;
    if (lng === null || lat === null) return null;
    return createGeoJSONCircle([lng, lat], anchor.radius_m || 50);
  }, [anchor, focused]);

  const bounds = useMemo(() => {
    const pts: Array<[number, number]> = located.map((v) => [v.lng, v.lat]);
    if (routeCoords && routeCoords.length >= 2) {
      for (const c of routeCoords) pts.push(c);
    }
    if (pts.length < 2) return null;
    let minLng = pts[0][0];
    let maxLng = pts[0][0];
    let minLat = pts[0][1];
    let maxLat = pts[0][1];
    for (const [lng, lat] of pts) {
      if (lng < minLng) minLng = lng;
      if (lng > maxLng) maxLng = lng;
      if (lat < minLat) minLat = lat;
      if (lat > maxLat) maxLat = lat;
    }
    if (Math.abs(maxLng - minLng) < 0.0005 && Math.abs(maxLat - minLat) < 0.0005) return null;
    return {
      ne: [maxLng, maxLat] as [number, number],
      sw: [minLng, minLat] as [number, number],
      paddingTop: 48,
      paddingBottom: 48,
      paddingLeft: 40,
      paddingRight: 40,
    };
  }, [located, routeCoords]);

  const hasMapboxToken = Boolean(process.env.EXPO_PUBLIC_MAPBOX_TOKEN);

  if (Platform.OS === 'web') {
    return (
      <View style={[styles.fallback, { height }]}>
        <Ionicons name="map-outline" size={34} color={colors.primary} />
        <Text style={styles.fallbackTitle}>Mapa nativo indisponível no navegador</Text>
        <Text style={styles.fallbackSub}>
          No aplicativo iOS/Android o mapa exibe todos os veículos com o ícone configurado no painel.
        </Text>
      </View>
    );
  }

  if (mapProvider === 'mapbox' && !hasMapboxToken) {
    return (
      <View style={[styles.fallback, { height }]}>
        <Ionicons name="key-outline" size={32} color={colors.primary} />
        <Text style={styles.fallbackTitle}>Token do mapa não configurado</Text>
        <Text style={styles.fallbackSub}>
          Defina EXPO_PUBLIC_MAPBOX_TOKEN nas variáveis de ambiente do app.
        </Text>
      </View>
    );
  }

  if (!located.length && !routeShape) {
    return (
      <View style={[styles.fallback, { height }]}>
        <Ionicons name="location-outline" size={34} color={colors.muted} />
        <Text style={styles.fallbackTitle}>Sem posição no mapa</Text>
        <Text style={styles.fallbackSub}>
          Nenhum veículo enviou coordenadas válidas ainda.
        </Text>
      </View>
    );
  }

  const handleRecenter = () => {
    if (!cameraRef.current) return;
    if (bounds && located.length > 1 && !focusVehicleId) {
      cameraRef.current.fitBounds(bounds.ne, bounds.sw, [48, 40, 48, 40], 450);
    } else if (focused) {
      cameraRef.current.setCamera({
        centerCoordinate: [focused.lng, focused.lat],
        zoomLevel: 15,
        animationDuration: 450,
      });
    }
  };

  const mapStyleUrl = satellite
    ? 'mapbox://styles/mapbox/satellite-streets-v12'
    : themeName === 'dark'
      ? 'mapbox://styles/mapbox/dark-v11'
      : 'mapbox://styles/mapbox/streets-v12';

  const useGoogle = mapProvider === 'google';

  return (
    <MapErrorBoundary onReset={() => setMapKey((k) => k + 1)}>
      <View style={[styles.wrap, { height }]}>
        <Mapbox.MapView
          key={`${mapKey}-${useGoogle ? 'g' : 'm'}-${satellite ? 'sat' : 'str'}-${themeName}`}
          style={StyleSheet.absoluteFillObject}
          styleURL={useGoogle ? undefined : mapStyleUrl}
          styleJSON={useGoogle ? googleStyleJson(satellite) : undefined}
          logoEnabled
          attributionEnabled
          scaleBarEnabled={false}
          compassEnabled={false}
        >
          {bounds && !focusVehicleId ? (
            <Mapbox.Camera
              ref={cameraRef}
              defaultSettings={{ bounds }}
              bounds={bounds}
              animationDuration={0}
            />
          ) : focused ? (
            <Mapbox.Camera
              ref={cameraRef}
              defaultSettings={{
                centerCoordinate: [focused.lng, focused.lat],
                zoomLevel: 15,
              }}
              centerCoordinate={[focused.lng, focused.lat]}
              zoomLevel={15}
              animationDuration={350}
            />
          ) : null}

          <Mapbox.Images images={VEHICLE_TOP_IMAGES} />

          {anchorShape ? (
            <Mapbox.ShapeSource id="anchorCircle" shape={anchorShape}>
              <Mapbox.FillLayer
                id="anchorFill"
                style={{ fillColor: 'rgba(227, 6, 19, 0.16)' }}
              />
              <Mapbox.LineLayer
                id="anchorLine"
                style={{
                  lineColor: colors.primary,
                  lineWidth: 2.5,
                  lineDasharray: [2, 2],
                }}
              />
            </Mapbox.ShapeSource>
          ) : null}

          {routeShape ? (
            <Mapbox.ShapeSource id="routeLine" shape={routeShape}>
              <Mapbox.LineLayer
                id="routeLayer"
                style={{
                  lineColor: colors.primary,
                  lineWidth: 4,
                  lineCap: 'round',
                  lineJoin: 'round',
                }}
              />
            </Mapbox.ShapeSource>
          ) : null}

          <Mapbox.ShapeSource
            id="vehiclesSource"
            shape={vehiclesGeoJson}
            onPress={(e: any) => {
              const id = e?.features?.[0]?.properties?.id;
              if (!id || !onSelect) return;
              const match = located.find((v) => v.id === String(id));
              if (match) onSelect(match);
            }}
          >
            <Mapbox.CircleLayer
              id="vehicleHalo"
              style={{
                circleRadius: 21,
                circleColor: '#FFFFFF',
                circleOpacity: 0.9,
                circleStrokeWidth: 2.5,
                circleStrokeColor: ['get', 'color'],
              }}
            />
            <Mapbox.SymbolLayer
              id="vehicleIcons"
              style={{
                iconImage: ['get', 'iconImage'],
                iconSize: 0.34,
                iconRotate: ['get', 'bearing'],
                iconRotationAlignment: 'map',
                iconAllowOverlap: true,
                iconIgnorePlacement: true,
              }}
            />
            <Mapbox.SymbolLayer
              id="vehicleLabels"
              style={{
                textField: ['get', 'label'],
                textSize: 11,
                textOffset: [0, 2.3],
                textColor: themeName === 'dark' ? '#FFFFFF' : '#17202A',
                textHaloColor: themeName === 'dark' ? '#14090B' : '#FFFFFF',
                textHaloWidth: 1.5,
                textAllowOverlap: located.length <= 10,
                textOptional: true,
              }}
            />
          </Mapbox.ShapeSource>
        </Mapbox.MapView>

        <View pointerEvents="box-none" style={styles.controls}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={satellite ? 'Modo ruas' : 'Modo satélite'}
            hitSlop={6}
            onPress={() => setSatellite((s) => !s)}
            style={({ pressed }) => [styles.ctrlBtn, pressed && styles.pressed]}
          >
            <Ionicons
              name={satellite ? 'map-outline' : 'earth-outline'}
              size={20}
              color={colors.text}
            />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Centralizar mapa"
            hitSlop={6}
            onPress={handleRecenter}
            style={({ pressed }) => [styles.ctrlBtn, pressed && styles.pressed]}
          >
            <Ionicons name="locate" size={20} color={colors.primary} />
          </Pressable>
        </View>
      </View>
    </MapErrorBoundary>
  );
}

function createStyles(colors: Palette) {
  return StyleSheet.create({
    wrap: {
      borderRadius: 20,
      overflow: 'hidden',
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.mapBg,
    },
    controls: {
      position: 'absolute',
      top: 10,
      right: 10,
      gap: 8,
      zIndex: 3,
    },
    ctrlBtn: {
      width: MIN_TOUCH,
      height: MIN_TOUCH,
      borderRadius: 16,
      backgroundColor: colors.card,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
      shadowColor: colors.shadow,
      shadowOpacity: 0.16,
      shadowRadius: 6,
      shadowOffset: { width: 0, height: 2 },
      elevation: 4,
    },
    pressed: { opacity: 0.78 },
    fallback: {
      borderRadius: 20,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.card,
      alignItems: 'center',
      justifyContent: 'center',
      padding: 22,
      gap: 8,
    },
    fallbackTitle: {
      fontSize: 16,
      fontWeight: '800',
      color: colors.text,
      textAlign: 'center',
    },
    fallbackSub: {
      fontSize: 13.5,
      lineHeight: 19,
      color: colors.muted,
      textAlign: 'center',
    },
  });
}
