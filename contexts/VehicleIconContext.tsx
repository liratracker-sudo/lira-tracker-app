import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { type ImageSourcePropType } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Svg, { Circle, Path } from 'react-native-svg';
import { Bus, Car, Truck } from 'lucide-react-native';

/**
 * Ícones top-down dos veículos, alinhados com os 7 valores de `map_icon` da plataforma:
 * car | moto | truck | van | bus | jetski | boat
 */
export type VehicleIconType =
  | 'car'
  | 'motorcycle'
  | 'moto'
  | 'truck'
  | 'van'
  | 'bus'
  | 'jetski'
  | 'boat';

export const DEFAULT_VEHICLE_ICON: VehicleIconType = 'car';

export const VEHICLE_TOP_IMAGES = {
  carTop: require('../assets/car-top.png'),
  motoTop: require('../assets/moto-top.png'),
  truckTop: require('../assets/truck-top.png'),
  vanTop: require('../assets/van-top.png'),
  busTop: require('../assets/bus-top.png'),
  jetskiTop: require('../assets/jetski-top.png'),
  boatTop: require('../assets/boat-top.png'),
} as const;

export type VehicleMapImageKey = keyof typeof VEHICLE_TOP_IMAGES;

export const VEHICLE_ICON_OPTIONS: Array<{
  type: VehicleIconType;
  label: string;
  mapImageKey: VehicleMapImageKey;
  topSprite: ImageSourcePropType;
}> = [
  { type: 'car', label: 'Carro', mapImageKey: 'carTop', topSprite: VEHICLE_TOP_IMAGES.carTop },
  { type: 'moto', label: 'Moto', mapImageKey: 'motoTop', topSprite: VEHICLE_TOP_IMAGES.motoTop },
  { type: 'truck', label: 'Caminhão', mapImageKey: 'truckTop', topSprite: VEHICLE_TOP_IMAGES.truckTop },
  { type: 'van', label: 'Van/Utilitário', mapImageKey: 'vanTop', topSprite: VEHICLE_TOP_IMAGES.vanTop },
  { type: 'bus', label: 'Ônibus', mapImageKey: 'busTop', topSprite: VEHICLE_TOP_IMAGES.busTop },
  { type: 'jetski', label: 'Jet ski', mapImageKey: 'jetskiTop', topSprite: VEHICLE_TOP_IMAGES.jetskiTop },
  { type: 'boat', label: 'Lancha', mapImageKey: 'boatTop', topSprite: VEHICLE_TOP_IMAGES.boatTop },
];

export function normalizeVehicleIconType(type: unknown): Exclude<VehicleIconType, 'motorcycle'> {
  if (type === 'motorcycle' || type === 'moto') return 'moto';
  if (type === 'truck' || type === 'van' || type === 'bus' || type === 'jetski' || type === 'boat') {
    return type;
  }
  return 'car';
}

export function getVehicleMapImageKey(type: VehicleIconType): VehicleMapImageKey {
  const norm = normalizeVehicleIconType(type);
  return VEHICLE_ICON_OPTIONS.find((o) => o.type === norm)?.mapImageKey ?? 'carTop';
}

export function getVehicleTopSprite(type: VehicleIconType): ImageSourcePropType {
  return VEHICLE_TOP_IMAGES[getVehicleMapImageKey(type)];
}

export function getVehicleIconLabel(type: VehicleIconType): string {
  const norm = normalizeVehicleIconType(type);
  return VEHICLE_ICON_OPTIONS.find((o) => o.type === norm)?.label ?? 'Carro';
}

const STORAGE_KEY = '@lira_vehicle_icons';

type IconMap = Record<string, VehicleIconType>;

interface VehicleIconContextType {
  icons: IconMap;
  getIcon: (vehicleId: string | number | undefined | null) => VehicleIconType;
  setIcon: (vehicleId: string | number, type: VehicleIconType) => Promise<void>;
}

const VehicleIconContext = createContext<VehicleIconContextType>({
  icons: {},
  getIcon: () => DEFAULT_VEHICLE_ICON,
  setIcon: async () => {},
});

function isValidType(v: any): v is VehicleIconType {
  return ['car', 'moto', 'motorcycle', 'truck', 'van', 'bus', 'jetski', 'boat'].includes(v);
}

export const VehicleIconProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [icons, setIcons] = useState<IconMap>({});
  const iconsRef = useRef<IconMap>({});

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((raw) => {
        if (!raw) return;
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          const clean: IconMap = {};
          Object.keys(parsed).forEach((k) => {
            if (isValidType(parsed[k])) clean[k] = normalizeVehicleIconType(parsed[k]);
          });
          iconsRef.current = clean;
          setIcons(clean);
        }
      })
      .catch(() => {});
  }, []);

  const getIcon = useCallback(
    (vehicleId: string | number | undefined | null): VehicleIconType => {
      if (vehicleId === undefined || vehicleId === null) return DEFAULT_VEHICLE_ICON;
      return icons[String(vehicleId)] ?? DEFAULT_VEHICLE_ICON;
    },
    [icons]
  );

  const setIcon = useCallback(async (vehicleId: string | number, type: VehicleIconType) => {
    const next: IconMap = {
      ...iconsRef.current,
      [String(vehicleId)]: normalizeVehicleIconType(type),
    };
    iconsRef.current = next;
    setIcons(next);
    try {
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {}
  }, []);

  const value = useMemo(() => ({ icons, getIcon, setIcon }), [icons, getIcon, setIcon]);

  return (
    <VehicleIconContext.Provider value={value}>{children}</VehicleIconContext.Provider>
  );
};

export function useVehicleIcons() {
  return useContext(VehicleIconContext);
}

/** Ícone vetorial do tipo de veículo (100% SVG, sem depender de fonte externa). */
export function VehicleTypeIcon({
  type,
  size = 20,
  color = '#111827',
}: {
  type: VehicleIconType;
  size?: number;
  color?: string;
}) {
  const norm = normalizeVehicleIconType(type);
  if (norm === 'truck') return <Truck size={size} color={color} />;
  if (norm === 'bus') return <Bus size={size} color={color} />;
  if (norm === 'moto') {
    return (
      <Svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <Circle cx="5.5" cy="17.5" r="3.5" />
        <Circle cx="18.5" cy="17.5" r="3.5" />
        <Path d="M15 6h2l2 5.5" />
        <Path d="M5.5 17.5L9 11h4.5l2.5 3.5h-4l-3-3.5" />
        <Path d="M18.5 17.5L16.5 11.5" />
        <Path d="M9 11L7.5 8.5H5.5" />
      </Svg>
    );
  }
  if (norm === 'van') {
    return (
      <Svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <Path d="M3 7a2 2 0 0 1 2-2h9.5a2 2 0 0 1 1.6.8L19.5 10H20a2 2 0 0 1 2 2v4a1 1 0 0 1-1 1h-1.8" />
        <Path d="M4.8 17H3a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1" />
        <Path d="M8.8 17h6.4" />
        <Path d="M14 5v5h5.5" />
        <Circle cx="6.8" cy="17" r="2" />
        <Circle cx="17.2" cy="17" r="2" />
      </Svg>
    );
  }
  if (norm === 'jetski' || norm === 'boat') {
    return (
      <Svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <Path d="M2 18c2 1.2 4 1.2 6 0s4-1.2 6 0 4 1.2 6 0" />
        <Path d="M4 13l3-7h10l3 7H4z" />
        <Path d="M12 6v7" />
      </Svg>
    );
  }
  return <Car size={size} color={color} />;
}
