import type { Vehicle as ApiVehicle } from '../services/api';
import { formatRelativeTime } from '../utils/date';
import { MAP_ICON_LABEL, parseMapIcon, type Vehicle, type VehicleStatus } from './types';

function shortAddress(address?: string | null): string {
  if (!address || !String(address).trim()) return '';
  const parts = String(address)
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  return parts.slice(0, 3).join(', ');
}

function formatAgeLabel(ageSec: number, recordedAt?: string | null): string {
  if (Number.isFinite(ageSec) && ageSec > 0) {
    if (ageSec < 60) return `há ${Math.round(ageSec)}s`;
    if (ageSec < 3600) return `há ${Math.floor(ageSec / 60)} min`;
    if (ageSec < 86400) return `há ${Math.floor(ageSec / 3600)}h`;
    const days = Math.floor(ageSec / 86400);
    return days === 1 ? 'ontem' : `há ${days} dias`;
  }
  if (recordedAt) return formatRelativeTime(recordedAt);
  return 'sem data';
}

export function adaptVehicle(raw: ApiVehicle): Vehicle {
  const s = raw.status;
  const p = raw.position;
  const offline = s.state === 'offline';
  let status: VehicleStatus = 'desligado';
  if (s.state === 'moving') status = 'andando';
  else if (s.state === 'stopped') status = 'parado';
  else status = 'desligado';

  const mapIcon = parseMapIcon((raw as any).map_icon ?? raw.raw?.map_icon);
  const lat = raw.latitude ?? p?.lat ?? null;
  const lng = raw.longitude ?? p?.lng ?? null;
  const validLat = typeof lat === 'number' && Number.isFinite(lat) && !(lat === 0 && lng === 0) ? lat : null;
  const validLng = typeof lng === 'number' && Number.isFinite(lng) && !(lat === 0 && lng === 0) ? lng : null;

  const rawBatt = s.battery_percent;
  const batteryPercent =
    typeof rawBatt === 'number' && Number.isFinite(rawBatt) && rawBatt >= 0 && rawBatt <= 100
      ? Math.round(rawBatt)
      : null;

  const signal =
    s.gsm_label && s.gsm_label !== 'Sem dados'
      ? s.gsm_label
      : raw.raw?.status?.gps_fix
        ? 'Ativo'
        : 'Sem dados';

  const canBlock =
    typeof (raw as any).can_block === 'boolean'
      ? (raw as any).can_block
      : typeof raw.raw?.can_block === 'boolean'
        ? raw.raw.can_block
        : true;

  return {
    id: String(raw.id),
    model: raw.title || raw.model || raw.plate || 'Veículo',
    plate: raw.plate || '',
    type: MAP_ICON_LABEL[mapIcon],
    status,
    offline,
    speedKmh: Math.round(Number(p?.speed_kmh) || 0),
    address: shortAddress(raw.address ?? p?.address),
    updatedAgo:
      validLat !== null || raw.recorded_at
        ? formatAgeLabel(s.position_age_sec, raw.recorded_at ?? p?.recorded_at)
        : 'sem posição',
    ignition: Boolean(s.ignition),
    batteryPercent,
    signal,
    mapIcon,
    lat: validLat,
    lng: validLng,
    heading: Number(p?.heading ?? p?.course ?? 0) || 0,
    canBlock,
    blocked: Boolean(s.blocked),
    trackerTestRequired: Boolean(
      (raw as any).tracker_test_required ?? raw.raw?.tracker_test_required
    ),
    raw,
  };
}

export function formatCurrencyBRL(value: number): string {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export function formatKmBR(value: number | null | undefined, decimals = 0): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '0 km';
  return `${value.toLocaleString('pt-BR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })} km`;
}
