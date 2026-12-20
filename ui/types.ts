import type { Vehicle as ApiVehicle } from '../services/api';

export type VehicleStatus = 'andando' | 'parado' | 'desligado';

/** Ícones configurados na plataforma (Veículos > Ícone no mapa). */
export type MapIcon = 'car' | 'moto' | 'truck' | 'van' | 'bus' | 'jetski' | 'boat';

export const MAP_ICON_LABEL: Record<MapIcon, string> = {
  car: 'Carro',
  moto: 'Moto',
  truck: 'Caminhão',
  van: 'Van/Utilitário',
  bus: 'Ônibus',
  jetski: 'Jet ski',
  boat: 'Lancha',
};

export function parseMapIcon(v: unknown): MapIcon {
  return (['car', 'moto', 'truck', 'van', 'bus', 'jetski', 'boat'] as const).includes(v as MapIcon)
    ? (v as MapIcon)
    : 'car';
}

/** Veículo já traduzido para as telas do Layout 2 (somente dados reais da API). */
export interface Vehicle {
  id: string;
  model: string;
  plate: string;
  type: string;
  status: VehicleStatus;
  offline: boolean;
  speedKmh: number;
  address: string;
  updatedAgo: string;
  ignition: boolean;
  batteryPercent: number | null;
  signal: string;
  mapIcon: MapIcon;
  lat: number | null;
  lng: number | null;
  heading: number;
  canBlock: boolean;
  blocked: boolean;
  trackerTestRequired: boolean;
  raw: ApiVehicle;
}

export type ScreenName =
  | 'login'
  | 'inicio'
  | 'veiculos'
  | 'detalhe'
  | 'mapa'
  | 'fatura'
  | 'alertas'
  | 'ajustes'
  | 'manutencao'
  | 'locacoes'
  | 'perfil';
