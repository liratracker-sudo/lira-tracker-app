/**
 * Serviço de API Lira Tracker
 * URL base: https://maps.liratracker.com.br/api/mobile
 * Todas as chamadas usam Authorization: Bearer <access_token>
 * Nunca inventar dados — tudo vem da API.
 */

import { Platform } from 'react-native';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import {
  formatSaoPauloDateTime,
  formatSaoPauloDate,
  formatDriverSince,
  formatRentalEnd,
} from '../utils/date';
import { supabase } from '../lib/supabase';

const API_BASE =
  process.env.EXPO_PUBLIC_API_BASE_URL ??
  'https://maps.liratracker.com.br/api/mobile';

// ─── Tipos de Domínio ─────────────────────────────────────────────────

export interface VehicleStatus {
  /** Estado atual: moving | stopped | off | offline */
  state: 'moving' | 'stopped' | 'off' | 'offline';
  /** Rótulo de qualidade do sinal GSM (ex: "Ótimo") */
  gsm_label: string;
  /** Nível de sinal 0–4 */
  gsm_level: number;
  /** Percentual de bateria interna */
  battery_percent: number;
  /** True se alimentado pela rede elétrica do veículo */
  power_connected: boolean;
  /** Segundos desde a última posição */
  position_age_sec: number;
  /** True se veículo bloqueado */
  blocked?: boolean;
  /** True se ignição ligada */
  ignition?: boolean;
}

export interface VehiclePosition {
  lat: number | null;
  lng: number | null;
  speed_kmh: number;
  course?: number;
  heading?: number;
  address?: string | null;
  recorded_at?: string;
}

export interface CurrentDriver {
  name: string;
  since?: string | null;
  /** Ex: 'Motorista: João desde 14:30' */
  formatted: string;
  raw?: any;
}

export interface CurrentRental {
  renter_name: string;
  expected_end_at?: string | null;
  late: boolean;
  /** Ex: 'Alugado para Maria até 20/11' */
  formatted: string;
  raw?: any;
}

export type VehicleImageSource = 'custom' | 'catalog' | 'category';

export interface VehicleImageAttribution {
  illustrative: boolean;
  author: string;
  source_label: string;
  license_name: string;
  license_url?: string | null;
  commons_page_url?: string | null;
  attribution_required?: boolean;
  share_alike?: boolean;
  review_status?: string;
}

export interface VehicleMediaResponse {
  vehicle_id: string | number;
  image_url: string;
  image_source: VehicleImageSource;
  has_custom_photo: boolean;
  image_updated_at: string | null;
  image_expires_at: string | null;
  image_attribution: VehicleImageAttribution | null;
}

export interface Vehicle {
  id: string | number;
  plate: string;
  title: string;
  model: string;
  map_icon?: string;
  can_block?: boolean;
  tracker_test_required?: boolean;
  client_name?: string;
  image_url?: string;
  image_source?: VehicleImageSource;
  has_custom_photo?: boolean;
  image_updated_at?: string | null;
  image_expires_at?: string | null;
  image_attribution?: VehicleImageAttribution | null;
  odometer_km: number;
  odometer_label: string;
  address?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  status: VehicleStatus;
  position: VehiclePosition;
  current_driver?: CurrentDriver | null;
  current_rental?: CurrentRental | null;
  recorded_at?: string;
  anchor_active: boolean;
  raw?: any;
}

export interface SnapPayload {
  vehicle_id: string | number;
  from: {
    latitude: number;
    longitude: number;
    recorded_at: string;
  };
  to: {
    latitude: number;
    longitude: number;
    recorded_at: string;
    speed_kmh: number;
  };
}

export interface SnapResponse {
  action: 'ignore' | 'stay' | 'move';
  path?: Array<[number, number] | { latitude?: number; longitude?: number; lat?: number; lng?: number }>;
  raw?: any;
}

export interface RentalItem {
  id: string | number;
  vehicle_id?: string | number | null;
  plate: string;
  vehicle_model?: string | null;
  renter_name: string;
  started_at?: string | null;
  started_at_formatted: string;
  expected_end_at?: string | null;
  expected_end_at_formatted: string;
  returned_at?: string | null;
  returned_at_formatted?: string | null;
  km_driven: number;
  km_driven_label: string;
  days: number;
  days_label: string;
  daily_rate?: number | null;
  deposit_amount?: number | null;
  estimated_total?: number | null;
  paid_amount?: number | null;
  payment_status?: string | null;
  pickup_label?: string | null;
  dropoff_label?: string | null;
  notes?: string | null;
  status: 'active' | 'late' | 'returned';
  status_label: string;
  late: boolean;
  raw?: any;
}

export interface AppAlertItem {
  id: string;
  type: string;
  kind: 'velocidade' | 'cerca' | 'ignicao' | 'bateria' | 'risco' | 'violacao' | 'manutencao' | string;
  title: string;
  vehicle: string;
  vehicle_id: string | null;
  plate: string | null;
  address: string;
  time: string;
  triggered_at: string;
  detail: string;
  level: 'critico' | 'atencao' | 'ok';
  read: boolean;
}

export interface MileageBucket {
  label: string;
  km: number;
}

export interface MileageResponse {
  period: 'today' | 'week' | 'month';
  total_km: number;
  buckets: MileageBucket[];
  km_today_by_vehicle: Record<string, number>;
}

export interface CompanyBrand {
  company_id: string;
  name: string;
  logo_url: string | null;
  support_phone: string | null;
  support_email: string | null;
  custom_domain: string | null;
  is_reseller: boolean;
}

export interface AnchorInfo {
  active: boolean;
  radius_m: number;
  lat?: number | null;
  lng?: number | null;
}

export interface ShareLink {
  id: string | number;
  url: string;
  vehicle_id: string | number;
  expires_at: string;
}

export interface ShareResponse {
  id: string | number;
  url: string;
  expires_at: string;
  error?: string;
}

export interface MaintenanceItem {
  id: string | number;
  vehicle_id: string | number;
  vehicle_plate?: string;
  title: string;
  type: string;
  interval_km: number;
  remaining_km: number;
  status: 'ok' | 'warning' | 'expired';
  status_label: string;
  last_service_date?: string;
  raw?: any;
}

export interface MaintenanceRecord {
  id: string | number;
  os_number?: number | null;
  os_label: string;
  opened_at?: string | null;
  formatted_date: string;
  description: string;
  technician?: string | null;
  status: 'open' | 'in_progress' | 'done' | string;
  status_label: string;
  issue_type?: string | null;
  raw?: any;
}

export interface VehicleMaintenanceData {
  vehicle_id: string | number;
  plate: string;
  model: string;
  odometer_km: number;
  plans: MaintenanceItem[];
  records: MaintenanceRecord[];
}

export interface Invoice {
  id: string | number;
  title: string;
  reference: string;
  amount: number;
  due_date: string;
  status: 'paid' | 'pending' | 'overdue';
  status_label: string;
  pix_code?: string | null;
  barcode?: string | null;
  pdf_url?: string | null;
  payment_url?: string | null;
  raw?: any;
}

export interface HistoryPoint {
  id?: string | number;
  latitude: number;
  longitude: number;
  speed_kmh: number;
  ignition: boolean;
  recorded_at: string;
  address?: string;
}

export interface HistoryEvent {
  id: string;
  type: 'start' | 'stop' | 'end' | string;
  title: string;
  at: string;
  duration_sec: number;
  latitude?: number | null;
  longitude?: number | null;
  address?: string | null;
}

export interface HistoryData {
  points: HistoryPoint[];
  events: HistoryEvent[];
}

// ─── Perfil / Onboarding ──────────────────────────────────────────────

export interface PendingVehicleKm {
  vehicle_id: string | number;
  plate: string;
  model: string;
  image_url?: string | null;
}

export interface PendingTrackerTest {
  id: string;
  vehicle_id: string;
  plate: string;
  brand?: string | null;
  model?: string | null;
}

export interface PendingUnblockInfo {
  test_id: string;
  vehicle_id: string;
  plate: string;
  brand?: string | null;
  model?: string | null;
  status: string;
  unblock_sent: boolean;
}

export type TrackerTestStepId =
  | 'ignition_on'
  | 'location'
  | 'block'
  | 'unblock'
  | 'ignition_off';

export interface TrackerTestStepState {
  status: 'pending' | 'running' | 'passed' | 'failed';
  started_at: string | null;
  ended_at: string | null;
  detail?: string | null;
  position_at?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  address?: string | null;
  command_sent_at?: string | null;
}

export interface TrackerTestStateResponse {
  vehicle: {
    id: string;
    plate: string;
    brand?: string | null;
    model?: string | null;
    has_device: boolean;
    tracker_test_required: boolean;
    tracker_tested_at: string | null;
  };
  status: 'idle' | 'running' | 'passed' | 'failed' | 'abandoned' | 'aborted';
  current_step: TrackerTestStepId | 'done' | null;
  restart_required: boolean;
  power_cut_restarts: number;
  power_cut_repeated_failed: boolean;
  pending_unblock: boolean;
  unblock_awaiting_confirm: boolean;
  blocked_by_test: boolean;
  step_timed_out: boolean;
  step_elapsed_sec: number;
  step_timeout_sec: number;
  command_sent: boolean;
  awaiting_manual_command_confirm: boolean;
  location: {
    ready: boolean;
    latitude: number | null;
    longitude: number | null;
    address: string | null;
    recorded_at: string | null;
  };
  failed_steps: TrackerTestStepId[];
  test: {
    id: string;
    status: string;
    post_key: boolean;
    abort_reason: string | null;
    attempt_number: number;
    current_step: TrackerTestStepId | 'done';
    steps: Record<TrackerTestStepId, TrackerTestStepState> | null;
    block_command_id: string | null;
    unblock_command_id: string | null;
    blocked_by_test: boolean;
    started_at: string;
    completed_at: string | null;
  } | null;
  narration: {
    key: string;
    text: string;
  };
}

export interface UserProfile {
  role?: 'client' | 'driver' | 'staff';
  email?: string | null;
  user_name?: string | null;
  can_block_vehicles?: boolean;
  onboarding_required: boolean;
  needs_nickname: boolean;
  vehicles_pending_km: PendingVehicleKm[];
  tracker_tests_pending: PendingTrackerTest[];
  pending_unblock: PendingUnblockInfo | null;
  greeting?: string | null;
  nickname?: string | null;
  has_active_rentals: boolean;
  rentals_enabled: boolean;
  map_provider: 'mapbox' | 'google';
  brand: CompanyBrand | null;
}

export interface NotificationPrefs {
  ignition_on: boolean;
  ignition_off: boolean;
  speed: boolean;
  power: boolean;
  maintenance: boolean;
  anchor: boolean;
  risk: boolean;
  geofence: boolean;
  low_battery: boolean;
  speed_limit_kmh: number;
}

// ─── HTTP Helper ──────────────────────────────────────────────────────

let onUnauthorizedCallback: (() => Promise<void> | void) | null = null;

export function setOnUnauthorizedCallback(cb: () => Promise<void> | void) {
  onUnauthorizedCallback = cb;
}

const APP_ID_HEADER: Record<string, string> = (() => {
  const out: Record<string, string> = {};
  const envId = (process.env.EXPO_PUBLIC_APP_ID ?? '').trim();
  if (envId) {
    out['X-App-Id'] = envId;
    return out;
  }
  const pkg = Constants.expoConfig?.android?.package;
  if (pkg && pkg !== 'com.liratracker.app') {
    out['X-App-Id'] = pkg;
  }
  return out;
})();

async function request<T>(
  path: string,
  token: string,
  options: RequestInit = {}
): Promise<T> {
  const url = `${API_BASE}${path.startsWith('/') ? path : `/${path}`}`;
  const controller = !options.signal ? new AbortController() : null;
  const timeoutId = controller ? setTimeout(() => controller.abort(), 15000) : null;

  let res: Response;
  try {
    res = await fetch(url, {
      ...options,
      signal: options.signal ?? controller?.signal,
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        ...APP_ID_HEADER,
        ...(options.headers as Record<string, string>),
      },
    });
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      throw new Error('Tempo limite de conexão esgotado. Tente novamente.');
    }
    throw err;
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }

  if (res.status === 401) {
    // 401: Apaga a sessão local e volta para o login
    try {
      await supabase.auth.signOut({ scope: 'local' });
    } catch {
      try {
        await supabase.auth.signOut();
      } catch {}
    }
    if (onUnauthorizedCallback) {
      try {
        await onUnauthorizedCallback();
      } catch (e) {
        console.warn('[API] Erro ao executar callback de 401:', e);
      }
    }
    throw new Error('Sessão expirada. Faça login novamente.');
  }

  if (!res.ok) {
    let msg = `Erro ${res.status}`;
    let payload: any = null;
    try {
      payload = await res.json();
      msg = payload.message ?? payload.error ?? msg;
    } catch {}
    const err: any = new Error(msg);
    err.status = res.status;
    if (payload && typeof payload === 'object') {
      err.code = payload.error ?? null;
      err.paymentUrl = payload.payment_url ?? null;
      err.supportPhone = payload.support_phone ?? null;
      err.supportEmail = payload.support_email ?? null;
      err.companyName = payload.company_name ?? null;
    }
    throw err;
  }

  return res.json();
}

// ─── Normalizador de Veículo ──────────────────────────────────────────

export function normalizeVehicle(raw: any): Vehicle {
  const s = raw.status ?? {};
  const p = raw.position ?? {};

  let state: VehicleStatus['state'] = 'offline';
  const rawState = (s.state ?? raw.state ?? raw.status_state ?? '').toLowerCase();
  if (rawState === 'moving' || rawState === 'em movimento') state = 'moving';
  else if (rawState === 'stopped' || rawState === 'parado')   state = 'stopped';
  else if (rawState === 'off' || rawState === 'desligado')    state = 'off';
  else if (rawState === 'offline')                            state = 'offline';
  else if (typeof raw.status === 'string') {
    if (raw.status === 'moving') state = 'moving';
    else if (raw.status === 'stopped') state = 'stopped';
    else if (raw.status === 'off')     state = 'off';
  }

  const speed = Number(p.speed_kmh ?? raw.speed ?? raw.velocidade ?? 0);
  if (state === 'stopped' && speed > 2) state = 'moving';

  const odometer_km = Number(
    raw.odometer_km ?? raw.odometer ?? raw.km ?? raw.quilometragem ?? 0
  );

  const odometer_label =
    raw.odometer_label ??
    raw.km_label ??
    (odometer_km > 0 ? `${odometer_km.toLocaleString('pt-BR')} km` : '0 km');

  const title =
    raw.title ??
    raw.titulo ??
    (raw.brand && raw.model
      ? `${raw.brand} ${raw.model}${raw.year ? ` ${raw.year}` : ''}`
      : null) ??
    raw.model ??
    raw.modelo ??
    raw.name ??
    'Veículo';

  // Lê latitude e longitude da raiz ou do objeto position como Number
  const rawLat = raw.latitude ?? raw.lat ?? p.latitude ?? p.lat;
  const rawLng = raw.longitude ?? raw.lng ?? p.longitude ?? p.lng;
  const parsedLat =
    rawLat !== undefined && rawLat !== null && rawLat !== ''
      ? Number(rawLat)
      : null;
  const parsedLng =
    rawLng !== undefined && rawLng !== null && rawLng !== ''
      ? Number(rawLng)
      : null;

  const isZeroCoord = parsedLat === 0 && parsedLng === 0;
  const validLat =
    parsedLat !== null && !isNaN(parsedLat) && !isZeroCoord ? parsedLat : null;
  const validLng =
    parsedLng !== null && !isNaN(parsedLng) && !isZeroCoord ? parsedLng : null;

  const address =
    raw.address ??
    p.address ??
    raw.endereco ??
    p.endereco ??
    raw.last_address ??
    p.last_address ??
    null;

  const course = Number(
    p.course ?? raw.course ?? p.heading ?? raw.heading ?? 0
  );

  // ─── Motorista atual ────────────────────────────────────────────────
  const rawDriver = raw.current_driver ?? raw.driver ?? raw.motorista;
  let current_driver: CurrentDriver | null = null;
  if (rawDriver) {
    const name = typeof rawDriver === 'string'
      ? rawDriver
      : (rawDriver.name ?? rawDriver.motorista ?? rawDriver.driver_name ?? '');
    if (name) {
      const since = typeof rawDriver === 'object' ? (rawDriver.since ?? rawDriver.desde ?? rawDriver.started_at) : null;
      const sinceFormatted = since ? formatDriverSince(since) : '';
      const formatted = sinceFormatted
        ? `Motorista: ${name} desde ${sinceFormatted}`
        : `Motorista: ${name}`;

      current_driver = {
        name,
        since,
        formatted,
        raw: rawDriver,
      };
    }
  }

  // ─── Locação atual ──────────────────────────────────────────────────
  const rawRental = raw.current_rental ?? raw.rental ?? raw.locacao;
  let current_rental: CurrentRental | null = null;
  if (rawRental) {
    const renter_name = typeof rawRental === 'string'
      ? rawRental
      : (rawRental.renter_name ?? rawRental.renter ?? rawRental.locatario ?? rawRental.client_name ?? '');
    if (renter_name) {
      const expected_end_at = typeof rawRental === 'object'
        ? (rawRental.expected_end_at ?? rawRental.end_date ?? rawRental.devolucao_prevista ?? rawRental.due_date)
        : null;
      const late = typeof rawRental === 'object'
        ? Boolean(rawRental.late ?? rawRental.atrasado ?? false)
        : false;
      const endFormatted = expected_end_at ? formatRentalEnd(expected_end_at) : '';
      const formatted = endFormatted
        ? `Alugado para ${renter_name} até ${endFormatted}`
        : `Alugado para ${renter_name}`;

      current_rental = {
        renter_name,
        expected_end_at,
        late,
        formatted,
        raw: rawRental,
      };
    }
  }

  return {
    id: raw.id ?? raw.vehicle_id ?? raw.device_id ?? String(Math.random()),
    plate: (raw.plate ?? raw.placa ?? raw.license_plate ?? '').toUpperCase(),
    title,
    model: raw.model ?? raw.modelo ?? raw.name ?? 'Veículo',
    map_icon: raw.map_icon ?? 'car',
    can_block: typeof raw.can_block === 'boolean' ? raw.can_block : true,
    tracker_test_required: Boolean(raw.tracker_test_required),
    client_name: raw.client_name ?? raw.cliente ?? raw.client,
    image_url: raw.image_url ?? raw.foto ?? raw.photo,
    image_source: raw.image_source,
    has_custom_photo: Boolean(raw.has_custom_photo),
    image_updated_at: raw.image_updated_at ?? null,
    image_expires_at: raw.image_expires_at ?? null,
    image_attribution: raw.image_attribution ?? null,
    odometer_km,
    odometer_label,
    address,
    latitude: validLat,
    longitude: validLng,
    status: {
      state,
      gsm_label:        s.gsm_label        ?? raw.signal_label ?? raw.signal ?? 'Sem sinal',
      gsm_level:        Number(s.gsm_level ?? raw.gsm_level     ?? raw.signal_level ?? 0),
      battery_percent:  Number(s.battery_percent ?? raw.battery ?? raw.battery_level ?? 100),
      power_connected:  Boolean(s.power_connected ?? raw.power_connected ?? raw.ignition ?? false),
      position_age_sec: Number(s.position_age_sec ?? raw.position_age_sec ?? 0),
      blocked:          Boolean(s.blocked ?? raw.blocked ?? raw.is_blocked ?? false),
      ignition:         Boolean(s.ignition ?? raw.ignition ?? raw.is_ignition_on ?? false),
    },
    position: {
      lat:      validLat,
      lng:      validLng,
      speed_kmh: speed,
      course,
      heading:  course,
      address,
      recorded_at: raw.recorded_at ?? raw.timestamp ?? raw.position_time ?? raw.time ?? raw.at ?? p.recorded_at ?? p.timestamp ?? p.time ?? new Date().toISOString(),
    },
    current_driver,
    current_rental,
    recorded_at: raw.recorded_at ?? raw.timestamp ?? raw.position_time ?? raw.time ?? raw.at ?? p.recorded_at ?? p.timestamp ?? p.time ?? new Date().toISOString(),
    anchor_active: Boolean(
      raw.anchor_active ??
      raw.anchor ??
      raw.is_anchor_active ??
      s.anchor_active ??
      s.anchor ??
      false
    ),
    raw,
  };
}

// ─── Normalizador Âncora ──────────────────────────────────────────────
function extractAnchorItem(data: any, vehicleId?: string | number): any {
  if (!data) return null;
  const vIdStr = vehicleId !== undefined ? String(vehicleId) : null;

  if (Array.isArray(data.anchors)) {
    if (vIdStr) {
      const match = data.anchors.find(
        (a: any) => String(a.vehicle_id ?? a.id ?? a.device_id) === vIdStr
      );
      if (match) return match;
    }
    return data.anchors[0] ?? null;
  }

  if (Array.isArray(data)) {
    if (vIdStr) {
      const match = data.find(
        (a: any) => String(a.vehicle_id ?? a.id ?? a.device_id) === vIdStr
      );
      if (match) return match;
    }
    return data[0] ?? null;
  }

  if (typeof data === 'object') {
    return data;
  }

  return null;
}

function normalizeAnchor(raw: any, vehicleId?: string | number): AnchorInfo {
  if (!raw) return { active: false, radius_m: 50 };
  const item = extractAnchorItem(raw, vehicleId) ?? raw;

  const active = Boolean(
    item.active ??
    item.anchor_active ??
    item.enabled ??
    item.is_active ??
    item.anchor ??
    false
  );

  return {
    active,
    radius_m: Number(item.radius_m ?? item.radius ?? item.raio ?? 50),
    lat: item.lat ?? item.latitude,
    lng: item.lng ?? item.longitude,
  };
}

// ─── Normalizador de Manutenções (Planos e Histórico) ─────────────────
export function normalizeMaintenanceRecord(raw: any): MaintenanceRecord {
  if (!raw || typeof raw !== 'object') {
    return {
      id: String(Math.random()),
      os_label: 'OS',
      formatted_date: '--/--/----',
      description: 'Sem descrição',
      technician: '',
      status: 'open',
      status_label: 'Aberta',
    };
  }

  const osNum =
    typeof raw.os_number === 'number'
      ? raw.os_number
      : raw.os_number && !isNaN(Number(raw.os_number))
      ? Number(raw.os_number)
      : null;

  const os_label =
    osNum !== null
      ? `OS #${String(osNum).padStart(4, '0')}`
      : raw.os_number
      ? `OS #${raw.os_number}`
      : 'OS';

  const rawStatus = String(raw.status ?? '').toLowerCase().trim();
  let status: MaintenanceRecord['status'] = 'open';
  let status_label = 'Aberta';

  if (rawStatus === 'done' || rawStatus === 'concluida' || rawStatus === 'concluída') {
    status = 'done';
    status_label = 'Concluída';
  } else if (rawStatus === 'in_progress' || rawStatus === 'em andamento' || rawStatus === 'andamento') {
    status = 'in_progress';
    status_label = 'Em andamento';
  } else {
    status = 'open';
    status_label = 'Aberta';
  }

  const opened_at = raw.opened_at ?? raw.created_at ?? raw.date ?? null;
  const formatted_date = opened_at ? formatSaoPauloDateTime(opened_at) : '--/--/----';

  const description = String(
    raw.description ?? raw.descricao ?? raw.title ?? raw.titulo ?? 'Sem descrição'
  ).trim();

  const technician = String(
    raw.technician ?? raw.oficina ?? raw.mecanico ?? raw.responsavel ?? ''
  ).trim();

  return {
    id: raw.id ?? raw._id ?? String(Math.random()),
    os_number: osNum,
    os_label,
    opened_at,
    formatted_date,
    description: description || 'Sem descrição',
    technician,
    status,
    status_label,
    issue_type: raw.issue_type ?? null,
    raw,
  };
}

export function normalizeMaintenancePlan(
  raw: any,
  vehicleId?: string | number,
  vehiclePlate?: string
): MaintenanceItem {
  if (!raw || typeof raw !== 'object') {
    return {
      id: String(Math.random()),
      vehicle_id: vehicleId ?? '',
      vehicle_plate: vehiclePlate,
      title: 'Manutenção',
      type: 'general',
      interval_km: 10000,
      remaining_km: 1000,
      status: 'ok',
      status_label: 'Em dia',
    };
  }

    // Se o backend retornou um objeto com id, retorne-o; se não, mantenha valor honesto
  const interval_km = Number(raw.interval_km ?? raw.intervalo ?? 0) || 0;
  const rawRemaining = raw.remaining_km ?? raw.restante;
  const remaining_km =
    typeof rawRemaining === 'number' && !isNaN(rawRemaining)
      ? rawRemaining
      : rawRemaining != null && rawRemaining !== '' && !isNaN(Number(rawRemaining))
      ? Number(rawRemaining)
      : 0;

  let status: 'ok' | 'warning' | 'expired' = 'ok';
  let status_label = 'Em dia';

  if (interval_km > 0 && remaining_km <= 0) {
    status = 'expired';
    status_label = 'Vencida';
  } else if (interval_km > 0 && remaining_km < interval_km * 0.25) {
    status = 'warning';
    status_label = `Faltam ${remaining_km.toLocaleString('pt-BR')} km`;
  }

  const rawTitle = raw.title ?? raw.titulo ?? raw.name ?? 'Manutenção';
  const cleanTitle = rawTitle === 'Preios' ? 'Freios' : String(rawTitle);

  return {
    id: raw.id ?? raw.plan_id ?? String(Math.random()),
    vehicle_id: raw.vehicle_id ?? vehicleId ?? '',
    vehicle_plate: raw.vehicle_plate ?? vehiclePlate,
    title: cleanTitle,
    type: String(raw.type ?? raw.tipo ?? 'general'),
    interval_km,
    remaining_km,
    status,
    status_label,
    last_service_date: raw.last_service_date ?? raw.ultima_troca,
    raw,
  };
}

// ─── Normalizador de Locações ─────────────────────────────────────────
export function normalizeRental(raw: any): RentalItem {
  if (!raw || typeof raw !== 'object') {
    return {
      id: String(Math.random()),
      plate: '---',
      renter_name: 'Locatário',
      started_at_formatted: '--/--/----',
      expected_end_at_formatted: '--/--/----',
      km_driven: 0,
      km_driven_label: '0 km',
      days: 1,
      days_label: '1 dia',
      status: 'active',
      status_label: 'Ativa',
      late: false,
    };
  }

  const plate = (raw.plate ?? raw.placa ?? raw.vehicle?.plate ?? raw.vehicle_plate ?? '').toUpperCase();
  const vehicle_model = raw.vehicle_model ?? raw.model ?? raw.modelo ?? raw.vehicle?.model ?? raw.vehicle?.title ?? null;
  const renter_name = raw.renter_name ?? raw.renter ?? raw.locatario ?? raw.client_name ?? raw.nome_locatario ?? 'Locatário';

  const started_at = raw.started_at ?? raw.start_date ?? raw.retirada ?? raw.created_at ?? null;
  const started_at_formatted = started_at ? formatSaoPauloDate(started_at) : '--/--/----';

  const expected_end_at = raw.expected_end_at ?? raw.end_date ?? raw.due_date ?? raw.devolucao_prevista ?? null;
  const expected_end_at_formatted = expected_end_at ? formatSaoPauloDate(expected_end_at) : '--/--/----';

  const returned_at = raw.returned_at ?? raw.return_date ?? raw.devolvido_em ?? null;
  const returned_at_formatted = returned_at ? formatSaoPauloDate(returned_at) : null;

  const km_driven = Number(raw.km_driven ?? raw.km_rodados ?? raw.distance_km ?? raw.km ?? 0);
  const km_driven_label = km_driven > 0 ? `${km_driven.toLocaleString('pt-BR')} km` : '0 km';

  // Dias
  let days = Number(raw.days ?? raw.dias ?? 0);
  if (!days && started_at) {
    try {
      const sDate = new Date(started_at).getTime();
      const eDate = returned_at ? new Date(returned_at).getTime() : Date.now();
      const diffMs = Math.max(0, eDate - sDate);
      days = Math.max(1, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
    } catch {
      days = 1;
    }
  }
  const rawDaysLabel = typeof raw.days_label === 'string' && raw.days_label.trim() ? raw.days_label.trim() : null;
  const days_label = rawDaysLabel ?? `${days} ${days === 1 ? 'dia' : 'dias'}`;

  // Estado: active | late | returned
  const rawStatus = (raw.status ?? raw.state ?? '').toLowerCase();
  const isLate = Boolean(raw.late ?? raw.atrasado ?? (rawStatus === 'late' || rawStatus === 'atrasado' || rawStatus === 'atrasada'));
  const isReturned = Boolean(raw.returned ?? (rawStatus === 'returned' || rawStatus === 'devolvido' || rawStatus === 'devolvida' || rawStatus === 'encerrado' || rawStatus === 'concluida'));

  let status: RentalItem['status'] = 'active';
  let status_label = 'Ativa';

  if (isReturned) {
    status = 'returned';
    status_label = 'Devolvida';
  } else if (isLate) {
    status = 'late';
    status_label = 'Atrasada';
  }

  return {
    id: raw.id ?? raw.rental_id ?? String(Math.random()),
    vehicle_id: raw.vehicle_id ?? raw.vehicle?.id ?? null,
    plate,
    vehicle_model,
    renter_name,
    started_at,
    started_at_formatted,
    expected_end_at,
    expected_end_at_formatted,
    returned_at,
    returned_at_formatted,
    km_driven,
    km_driven_label,
    days,
    days_label,
    daily_rate: raw.daily_rate != null && Number(raw.daily_rate) > 0 ? Number(raw.daily_rate) : null,
    deposit_amount: raw.deposit_amount != null ? Number(raw.deposit_amount) : null,
    estimated_total: raw.estimated_total != null ? Number(raw.estimated_total) : null,
    paid_amount: raw.paid_amount != null ? Number(raw.paid_amount) : null,
    payment_status: raw.payment_status ?? null,
    pickup_label: raw.pickup_label ?? started_at_formatted,
    dropoff_label: raw.dropoff_label ?? expected_end_at_formatted,
    notes: raw.notes ?? null,
    status,
    status_label,
    late: isLate,
    raw,
  };
}

// ─── Serviço de API ───────────────────────────────────────────────────
export const api = {
  // ── Veículos ─────────────────────────────────────────────────────
  async getVehicles(token: string): Promise<Vehicle[]> {
    const data = await request<any>('/vehicles', token);
    const list = Array.isArray(data) ? data : data.vehicles ?? data.data ?? [];
    return list.map(normalizeVehicle);
  },

  async getVehicle(token: string, id: string | number): Promise<Vehicle> {
    try {
      const data = await request<any>(`/vehicles/${id}`, token);
      return normalizeVehicle(data.vehicle ?? data.data ?? data);
    } catch {
      const all = await this.getVehicles(token);
      const found = all.find(
        (v) => String(v.id) === String(id) || v.plate === String(id)
      );
      if (found) return found;
      throw new Error('Veículo não encontrado.');
    }
  },

  // ── Âncora ───────────────────────────────────────────────────────
  async getAnchor(token: string, vehicleId: string | number): Promise<AnchorInfo> {
    try {
      let data: any = null;
      try {
        data = await request<any>(`/anchor?vehicle_id=${vehicleId}`, token);
      } catch {
        data = await request<any>('/anchor', token);
      }

      const item = extractAnchorItem(data, vehicleId);
      // Se não encontrou item no retorno com query, tenta GET /anchor geral
      if (!item && data && !data.active && !data.anchors) {
        try {
          const allData = await request<any>('/anchor', token);
          return normalizeAnchor(allData, vehicleId);
        } catch {}
      }

      return normalizeAnchor(item ?? data, vehicleId);
    } catch {
      return { active: false, radius_m: 50 };
    }
  },

  async setAnchor(
    token: string,
    payload: { vehicle_id: string | number; action: 'on' | 'off'; radius_m?: number }
  ): Promise<AnchorInfo> {
    const res = await request<any>('/anchor', token, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    // A API sinaliza falha com campo "error"
    if (res?.error) {
      throw new Error(String(res.error));
    }
    return normalizeAnchor(res);
  },

  // ── Comando (bloquear / desbloquear) ─────────────────────────────
  async sendCommand(
    token: string,
    payload: {
      vehicle_id: string | number;
      type?: 'block' | 'unblock';
      action?: 'block' | 'unblock';
      raw?: any;
      [key: string]: any;
    }
  ): Promise<{ status?: string; success?: boolean; message?: string; error?: string | null }> {
    const cmdType = (payload.type || payload.action || 'block') as 'block' | 'unblock';

    // Garante vehicle_id como string (padrão esperado pela API /command e pelo app web)
    const rawVehicleId =
      payload.raw?.id ??
      payload.raw?.vehicle_id ??
      payload.vehicle_id;
    const vehicleId = String(rawVehicleId);

    const res = await request<any>('/command', token, {
      method: 'POST',
      body: JSON.stringify({
        vehicle_id: vehicleId,
        type: cmdType,
      }),
    });

    if (res?.status === 'failed') {
      throw new Error(res.error || 'Falha ao executar o comando no veículo.');
    }

    return res;
  },

  // ── Manutenção ───────────────────────────────────────────────────
  async getMaintenanceData(
    token: string,
    vehicleId?: string | number
  ): Promise<{
    plans: MaintenanceItem[];
    records: MaintenanceRecord[];
    vehicles: VehicleMaintenanceData[];
  }> {
    const q = vehicleId ? `?vehicle_id=${vehicleId}` : '';
    const data = await request<any>(`/maintenance${q}`, token);

    let rawVehicles: any[] = [];
    if (Array.isArray(data)) {
      rawVehicles = data;
    } else if (data && typeof data === 'object') {
      if (Array.isArray(data.vehicles)) {
        rawVehicles = data.vehicles;
      } else if (Array.isArray(data.data)) {
        rawVehicles = data.data;
      } else if (Array.isArray(data.maintenance)) {
        rawVehicles = data.maintenance;
      }
    }

    // Se o backend retornou diretamente uma lista de planos (legado)
    if (rawVehicles.length > 0 && !('plans' in rawVehicles[0]) && !('records' in rawVehicles[0])) {
      const plans = rawVehicles.map((p) => normalizeMaintenancePlan(p, vehicleId));
      return { plans, records: [], vehicles: [] };
    }

    const mappedVehicles: VehicleMaintenanceData[] = rawVehicles.map((v: any) => {
      const vId = v.id ?? v.vehicle_id ?? '';
      const vPlate = (v.plate ?? v.placa ?? '').toUpperCase();
      const rawPlans = Array.isArray(v.plans) ? v.plans : Array.isArray(v.planos) ? v.planos : [];
      const rawRecords = Array.isArray(v.records) ? v.records : Array.isArray(v.historico) ? v.historico : [];

      return {
        vehicle_id: vId,
        plate: vPlate,
        model: v.model ?? v.modelo ?? 'Veículo',
        odometer_km: Number(v.odometer_km ?? v.km ?? 0),
        plans: rawPlans.map((p: any) => normalizeMaintenancePlan(p, vId, vPlate)),
        records: rawRecords.map((r: any) => normalizeMaintenanceRecord(r)),
      };
    });

    if (vehicleId && mappedVehicles.length > 0) {
      const found = mappedVehicles.find(
        (v) => String(v.vehicle_id) === String(vehicleId) || v.plate === String(vehicleId)
      );
      if (found) {
        return {
          plans: found.plans,
          records: found.records,
          vehicles: mappedVehicles,
        };
      }
    }

    if (mappedVehicles.length > 0) {
      return {
        plans: mappedVehicles[0].plans,
        records: mappedVehicles[0].records,
        vehicles: mappedVehicles,
      };
    }

    return { plans: [], records: [], vehicles: [] };
  },

  async getMaintenance(
    token: string,
    vehicleId?: string | number
  ): Promise<MaintenanceItem[]> {
    const res = await this.getMaintenanceData(token, vehicleId);
    return res.plans;
  },

  async saveMaintenancePlan(
    token: string,
    payload: {
      vehicle_id: string | number;
      title: string;
      interval_km?: number | null;
      warn_km?: number | null;
      last_done_km?: number | null;
      interval_months?: number | null;
      type?: string;
      raw_vehicle?: any;
    }
  ): Promise<{ success: boolean; message?: string }> {
    const candId = payload.vehicle_id ?? payload.raw_vehicle?.id;
    const vehicleId = !isNaN(Number(candId)) ? Number(candId) : candId;

    const body: Record<string, any> = {
      action: 'save_plan',
      vehicle_id: vehicleId,
      name: payload.title,    // Campo obrigatório exigido pela API FleetMap
      title: payload.title,   // Enviado por compatibilidade
      type: payload.type ?? 'general',
    };

    // Campos numéricos: envie apenas se preenchidos (omita se null ou undefined)
    if (typeof payload.interval_km === 'number' && !isNaN(payload.interval_km) && payload.interval_km > 0) {
      body.interval_km = payload.interval_km;
      body.interval = payload.interval_km;
    }
    if (typeof payload.warn_km === 'number' && !isNaN(payload.warn_km) && payload.warn_km > 0) {
      body.warn_km = payload.warn_km;
    }
    if (typeof payload.last_done_km === 'number' && !isNaN(payload.last_done_km) && payload.last_done_km >= 0) {
      body.last_done_km = payload.last_done_km;
    }
    if (typeof payload.interval_months === 'number' && !isNaN(payload.interval_months) && payload.interval_months > 0) {
      body.interval_months = payload.interval_months;
    }

    return request('/maintenance', token, {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  async completeMaintenancePlan(
    token: string,
    payload: {
      vehicle_id: string | number;
      plan_id: string | number;
      raw_vehicle?: any;
    }
  ): Promise<{ success: boolean; message?: string }> {
    const candId = payload.vehicle_id ?? payload.raw_vehicle?.id;
    const vehicleId = !isNaN(Number(candId)) ? Number(candId) : candId;
    const planId = !isNaN(Number(payload.plan_id)) ? Number(payload.plan_id) : payload.plan_id;

    return request('/maintenance', token, {
      method: 'POST',
      body: JSON.stringify({
        action: 'complete_plan',
        vehicle_id: vehicleId,
        plan_id: planId,
        id: planId,
      }),
    });
  },

  async deleteMaintenancePlan(
    token: string,
    payload: {
      vehicle_id: string | number;
      plan_id: string | number;
      raw_vehicle?: any;
    }
  ): Promise<{ success: boolean; message?: string }> {
    const candId = payload.vehicle_id ?? payload.raw_vehicle?.id;
    const vehicleId = !isNaN(Number(candId)) ? Number(candId) : candId;
    const planId = !isNaN(Number(payload.plan_id)) ? Number(payload.plan_id) : payload.plan_id;

    return request('/maintenance', token, {
      method: 'POST',
      body: JSON.stringify({
        action: 'delete_plan',
        vehicle_id: vehicleId,
        plan_id: planId,
        id: planId,
      }),
    });
  },

  // ── Faturas ──────────────────────────────────────────────────────
  async getInvoices(token: string): Promise<Invoice[]> {
    const data = await request<any>('/invoices', token);
    const list = Array.isArray(data) ? data : data.invoices ?? data.data ?? [];

    return list.map((raw: any): Invoice => {
      const st = (raw.status ?? '').toLowerCase();
      let status: Invoice['status'] = 'pending';
      let status_label = 'Pendente';
      if (st === 'paid' || st === 'pago' || st === 'paga') {
        status = 'paid'; status_label = 'Pago';
      } else if (st === 'overdue' || st === 'vencido' || st === 'vencida') {
        status = 'overdue'; status_label = 'Vencida';
      }

      return {
        id: raw.id ?? String(Math.random()),
        title: raw.title ?? (raw.reference ? `Mensalidade — ${raw.reference}` : 'Mensalidade'),
        reference: raw.reference ?? raw.mes ?? '',
        amount: Number(raw.amount ?? raw.valor ?? 0),
        due_date: raw.due_date ?? raw.vencimento ?? '',
        status,
        status_label,
        pix_code: raw.pix_code ?? raw.pix ?? raw.copia_e_cola ?? null,
        barcode:  raw.barcode  ?? raw.codigo_barras ?? null,
        pdf_url:  raw.pdf_url  ?? raw.link ?? null,
        payment_url: raw.payment_url ?? raw.paymentUrl ?? raw.checkout_url ?? raw.link_pagamento ?? raw.url ?? null,
        raw,
      };
    });
  },

  // ── Histórico ────────────────────────────────────────────────────
  async getHistory(
    token: string,
    vehicleId: string | number,
    from?: string,
    to?: string
  ): Promise<HistoryData> {
    const params = new URLSearchParams({ vehicle_id: String(vehicleId) });
    if (from) params.set('from', from);
    if (to) params.set('to', to);

    const data = await request<any>(`/history?${params.toString()}`, token);
    const rawPoints = Array.isArray(data)
      ? data
      : data.points ?? data.positions ?? data.history ?? data.data ?? [];

    const rawEvents = Array.isArray(data?.events) ? data.events : [];

    const points: HistoryPoint[] = rawPoints.map((r: any): HistoryPoint => ({
      id: r.id,
      latitude: Number(r.latitude ?? r.lat),
      longitude: Number(r.longitude ?? r.lng ?? r.lon),
      speed_kmh: Number(r.speed_kmh ?? r.speed ?? r.velocidade ?? 0),
      ignition: Boolean(r.ignition ?? r.ignicao ?? false),
      recorded_at:
        r.recorded_at ??
        r.timestamp ??
        r.data_hora ??
        r.created_at ??
        new Date().toISOString(),
      address: r.address ?? r.endereco ?? null,
    }));

    const events: HistoryEvent[] = rawEvents.map((e: any, idx: number): HistoryEvent => {
      const rawType = (e.type ?? e.event ?? e.tipo ?? '').toLowerCase();
      let title = 'Evento';
      let type = rawType;
      if (rawType === 'start' || rawType === 'saida' || rawType === 'saída') {
        title = 'Saída';
        type = 'start';
      } else if (rawType === 'stop' || rawType === 'parada') {
        title = 'Parada';
        type = 'stop';
      } else if (rawType === 'end' || rawType === 'chegada') {
        title = 'Chegada';
        type = 'end';
      }

      const durationSec = Number(e.duration_sec ?? e.duration ?? e.duracao ?? 0);
      const lat = e.latitude ?? e.lat;
      const lng = e.longitude ?? e.lng ?? e.lon;

      return {
        id: String(e.id ?? `event-${idx}-${e.at ?? ''}`),
        type,
        title,
        at: e.at ?? e.recorded_at ?? e.timestamp ?? e.created_at ?? new Date().toISOString(),
        duration_sec: durationSec,
        latitude: lat !== undefined && lat !== null ? Number(lat) : null,
        longitude: lng !== undefined && lng !== null ? Number(lng) : null,
        address: e.address ?? e.endereco ?? null,
      };
    });

    return { points, events };
  },

  // ── Preferências de Notificação ─────────────────────────────────
  async getNotificationPrefs(token: string): Promise<NotificationPrefs> {
    const data = await request<any>('/notification-prefs', token);
    const root = data?.data ?? data?.preferences ?? data ?? {};
    const lim = Number(root.speed_limit_kmh ?? root.speed_limit ?? 80);

    return {
      ignition_on: root.ignition_on !== false,
      ignition_off: root.ignition_off !== false,
      speed: (root.speed ?? root.overspeed) !== false,
      power: (root.power ?? root.power_cut) !== false,
      maintenance: root.maintenance !== false,
      anchor: root.anchor !== false,
      risk: root.risk !== false,
      geofence: root.geofence !== false,
      low_battery: root.low_battery !== false,
      speed_limit_kmh: Number.isFinite(lim) && lim >= 30 && lim <= 220 ? Math.round(lim) : 80,
    };
  },

  async updateNotificationPrefs(
    token: string,
    partial: Partial<NotificationPrefs>
  ): Promise<NotificationPrefs> {
    const data = await request<any>('/notification-prefs', token, {
      method: 'PUT',
      body: JSON.stringify(partial),
    });
    const root = data?.data ?? data?.preferences ?? data ?? {};
    const lim = Number(root.speed_limit_kmh ?? root.speed_limit ?? partial.speed_limit_kmh ?? 80);
    return {
      ignition_on: root.ignition_on !== false,
      ignition_off: root.ignition_off !== false,
      speed: (root.speed ?? root.overspeed) !== false,
      power: (root.power ?? root.power_cut) !== false,
      maintenance: root.maintenance !== false,
      anchor: root.anchor !== false,
      risk: root.risk !== false,
      geofence: root.geofence !== false,
      low_battery: root.low_battery !== false,
      speed_limit_kmh: Number.isFinite(lim) && lim >= 30 && lim <= 220 ? Math.round(lim) : 80,
    };
  },

  // ── Alertas ─────────────────────────────────────────────────────
  async getAlerts(
    token: string,
    period: 'today' | 'week' = 'today'
  ): Promise<{ alerts: AppAlertItem[]; unread_count: number }> {
    const data = await request<any>(`/alerts?period=${period}`, token);
    const alerts: AppAlertItem[] = Array.isArray(data?.alerts) ? data.alerts : [];
    const unread_count =
      typeof data?.unread_count === 'number'
        ? data.unread_count
        : alerts.filter((a) => !a.read).length;
    return { alerts, unread_count };
  },

  // ── Quilometragem ───────────────────────────────────────────────
  async getMileage(
    token: string,
    period: 'today' | 'week' | 'month' = 'week',
    vehicleId?: string | number
  ): Promise<MileageResponse> {
    const q = new URLSearchParams({ period });
    if (vehicleId !== undefined && vehicleId !== null && String(vehicleId)) {
      q.set('vehicle_id', String(vehicleId));
    }
    const data = await request<any>(`/mileage?${q.toString()}`, token);
    return {
      period: data?.period ?? period,
      total_km: Number(data?.total_km) || 0,
      buckets: Array.isArray(data?.buckets) ? data.buckets : [],
      km_today_by_vehicle:
        data?.km_today_by_vehicle && typeof data.km_today_by_vehicle === 'object'
          ? data.km_today_by_vehicle
          : {},
    };
  },

  // ── Hodômetro ───────────────────────────────────────────────────
  async setOdometer(
    token: string,
    vehicleId: string | number,
    odometerKm: number
  ): Promise<{ ok: boolean }> {
    return request<{ ok: boolean }>('/maintenance', token, {
      method: 'POST',
      body: JSON.stringify({
        action: 'set_odometer',
        vehicle_id: String(vehicleId),
        odometer_km: Math.max(0, Math.round(odometerKm)),
      }),
    });
  },

  // ── Perfil / Onboarding ─────────────────────────────────────────
  async getProfile(token: string): Promise<UserProfile> {
    const raw = await request<any>('/profile', token);
    const data = raw?.data ?? raw;
    const pending = Array.isArray(data.vehicles_pending_km)
      ? data.vehicles_pending_km
      : Array.isArray(data.pending_vehicles)
      ? data.pending_vehicles
      : [];

    const has_active_rentals = Boolean(
      data.has_active_rentals ??
      raw?.has_active_rentals ??
      data.has_rentals ??
      data.active_rentals ??
      false
    );

    const trackerPendingRaw = Array.isArray(data.tracker_tests_pending)
      ? data.tracker_tests_pending
      : [];
    const rawPendingUnblock = data.pending_unblock ?? null;

    const rawBrand = data.brand ?? null;
    const brand: CompanyBrand | null =
      rawBrand && typeof rawBrand === 'object'
        ? {
            company_id: String(rawBrand.company_id ?? ''),
            name: String(rawBrand.name ?? ''),
            logo_url: rawBrand.logo_url ?? null,
            support_phone: rawBrand.support_phone ?? null,
            support_email: rawBrand.support_email ?? null,
            custom_domain: rawBrand.custom_domain ?? null,
            is_reseller: Boolean(rawBrand.is_reseller),
          }
        : null;

    const rentals_enabled = Boolean(
      data.rentals_enabled ?? raw?.rentals_enabled ?? has_active_rentals
    );

    const map_provider: 'mapbox' | 'google' =
      data.map_provider === 'google' ? 'google' : 'mapbox';

    return {
      role: data.role ?? 'client',
      email: data.email ?? null,
      user_name: data.user_name ?? data.nickname ?? null,
      can_block_vehicles: typeof data.can_block_vehicles === 'boolean' ? data.can_block_vehicles : true,
      onboarding_required: Boolean(data.onboarding_required ?? data.needs_onboarding ?? false),
      needs_nickname: Boolean(data.needs_nickname ?? data.require_nickname ?? false),
      vehicles_pending_km: pending.map((v: any) => ({
        vehicle_id: v.vehicle_id ?? v.id,
        plate: (v.plate ?? v.placa ?? '').toUpperCase(),
        model: v.model ?? v.modelo ?? 'Veículo',
        image_url: v.image_url ?? v.foto ?? v.photo ?? null,
      })),
      tracker_tests_pending: trackerPendingRaw.map((v: any) => ({
        id: String(v.id ?? v.vehicle_id),
        vehicle_id: String(v.vehicle_id ?? v.id),
        plate: String(v.plate ?? v.placa ?? '').toUpperCase(),
        brand: v.brand ?? v.marca ?? null,
        model: v.model ?? v.modelo ?? null,
      })),
      pending_unblock: rawPendingUnblock
        ? {
            test_id: String(rawPendingUnblock.test_id),
            vehicle_id: String(rawPendingUnblock.vehicle_id),
            plate: String(rawPendingUnblock.plate ?? '').toUpperCase(),
            brand: rawPendingUnblock.brand ?? null,
            model: rawPendingUnblock.model ?? null,
            status: String(rawPendingUnblock.status ?? 'abandoned'),
            unblock_sent: Boolean(rawPendingUnblock.unblock_sent),
          }
        : null,
      greeting: data.greeting ?? data.saudacao ?? null,
      nickname: data.nickname ?? data.apelido ?? null,
      has_active_rentals,
      rentals_enabled,
      map_provider,
      brand,
    };
  },

  async updateProfile(
    token: string,
    payload: { nickname?: string; odometers?: { vehicle_id: string | number; km: string }[] }
  ): Promise<UserProfile> {
    const raw = await request<any>('/profile', token, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    const data = raw?.data ?? raw;
    const pending = Array.isArray(data.vehicles_pending_km)
      ? data.vehicles_pending_km
      : Array.isArray(data.pending_vehicles)
      ? data.pending_vehicles
      : [];

    const has_active_rentals = Boolean(
      data.has_active_rentals ??
      raw?.has_active_rentals ??
      data.has_rentals ??
      data.active_rentals ??
      false
    );

    const trackerPendingRaw = Array.isArray(data.tracker_tests_pending)
      ? data.tracker_tests_pending
      : [];
    const rawPendingUnblock = data.pending_unblock ?? null;

    const rawBrand = data.brand ?? null;
    const brand: CompanyBrand | null =
      rawBrand && typeof rawBrand === 'object'
        ? {
            company_id: String(rawBrand.company_id ?? ''),
            name: String(rawBrand.name ?? ''),
            logo_url: rawBrand.logo_url ?? null,
            support_phone: rawBrand.support_phone ?? null,
            support_email: rawBrand.support_email ?? null,
            custom_domain: rawBrand.custom_domain ?? null,
            is_reseller: Boolean(rawBrand.is_reseller),
          }
        : null;

    const rentals_enabled = Boolean(
      data.rentals_enabled ?? raw?.rentals_enabled ?? has_active_rentals
    );

    const map_provider: 'mapbox' | 'google' =
      data.map_provider === 'google' ? 'google' : 'mapbox';

    return {
      role: data.role ?? 'client',
      email: data.email ?? null,
      user_name: data.user_name ?? data.nickname ?? null,
      can_block_vehicles: typeof data.can_block_vehicles === 'boolean' ? data.can_block_vehicles : true,
      onboarding_required: Boolean(data.onboarding_required ?? data.needs_onboarding ?? false),
      needs_nickname: Boolean(data.needs_nickname ?? data.require_nickname ?? false),
      vehicles_pending_km: pending.map((v: any) => ({
        vehicle_id: v.vehicle_id ?? v.id,
        plate: (v.plate ?? v.placa ?? '').toUpperCase(),
        model: v.model ?? v.modelo ?? 'Veículo',
        image_url: v.image_url ?? v.foto ?? v.photo ?? null,
      })),
      tracker_tests_pending: trackerPendingRaw.map((v: any) => ({
        id: String(v.id ?? v.vehicle_id),
        vehicle_id: String(v.vehicle_id ?? v.id),
        plate: String(v.plate ?? v.placa ?? '').toUpperCase(),
        brand: v.brand ?? v.marca ?? null,
        model: v.model ?? v.modelo ?? null,
      })),
      pending_unblock: rawPendingUnblock
        ? {
            test_id: String(rawPendingUnblock.test_id),
            vehicle_id: String(rawPendingUnblock.vehicle_id),
            plate: String(rawPendingUnblock.plate ?? '').toUpperCase(),
            brand: rawPendingUnblock.brand ?? null,
            model: rawPendingUnblock.model ?? null,
            status: String(rawPendingUnblock.status ?? 'abandoned'),
            unblock_sent: Boolean(rawPendingUnblock.unblock_sent),
          }
        : null,
      greeting: data.greeting ?? data.saudacao ?? null,
      nickname: data.nickname ?? data.apelido ?? null,
      has_active_rentals,
      rentals_enabled,
      map_provider,
      brand,
    };
  },

  // ── Teste Guiado do Rastreador ───────────────────────────────────
  async getTrackerTest(
    token: string,
    vehicleId: string | number
  ): Promise<TrackerTestStateResponse> {
    return request<TrackerTestStateResponse>(
      `/tracker-test?vehicle_id=${encodeURIComponent(String(vehicleId))}`,
      token
    );
  },

  async postTrackerTest(
    token: string,
    payload:
      | { action: 'start'; vehicle_id: string; post_key: boolean }
      | { action: 'confirm_location'; vehicle_id: string; ok: boolean }
      | { action: 'send_block'; vehicle_id: string }
      | { action: 'send_unblock'; vehicle_id: string }
      | { action: 'confirm_command'; vehicle_id: string; ok: boolean }
      | { action: 'retry'; vehicle_id: string }
      | { action: 'fail_step'; vehicle_id: string }
      | { action: 'postpone'; vehicle_id: string }
      | { action: 'abandon'; vehicle_id: string }
  ): Promise<TrackerTestStateResponse> {
    return request<TrackerTestStateResponse>('/tracker-test', token, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  // ── Push Token ──────────────────────────────────────────────────
  async registerPushToken(
    token: string,
    pushToken: string,
    extra?: {
      platform?: string;
      device_model?: string;
      os_version?: string;
      app_version?: string;
    } | string
  ): Promise<{ success: boolean; message?: string }> {
    let platform = Platform.OS === 'ios' ? 'ios' : 'android';
    let device_model: string =
      Device.modelName ||
      Device.deviceName ||
      Device.designName ||
      (Platform.OS === 'android' ? 'Dispositivo Android' : 'Dispositivo iOS');
    let os_version: string | undefined = Device.osVersion || String(Platform.Version);
    let app_version: string | undefined =
      Constants.expoConfig?.version ?? Constants.nativeAppVersion ?? '1.0.0';

    if (typeof extra === 'string') {
      platform = extra;
    } else if (extra) {
      if (extra.platform) platform = extra.platform;
      if (extra.device_model) device_model = extra.device_model;
      if (extra.os_version) os_version = extra.os_version;
      if (extra.app_version) app_version = extra.app_version;
    }

    return request('/push-token', token, {
      method: 'POST',
      body: JSON.stringify({
        token: pushToken,
        push_token: pushToken,
        platform,
        device_model,
        os_version,
        app_version,
      }),
    });
  },

  async removePushToken(
    token: string,
    pushToken: string,
    platform: string = 'android'
  ): Promise<{ success: boolean; message?: string }> {
    return request('/push-token', token, {
      method: 'DELETE',
      body: JSON.stringify({
        token: pushToken,
        push_token: pushToken,
        platform,
      }),
    });
  },

  async sendPushTest(
    token: string
  ): Promise<{ ok: boolean; sent: number; lastError?: string | null; message?: string }> {
    return request('/push-test', token, {
      method: 'POST',
      body: JSON.stringify({}),
    });
  },

  // ── Snap to Roads / Animação de Movimento ─────────────────────────
  async snap(token: string, payload: SnapPayload): Promise<SnapResponse> {
    return request<SnapResponse>('/snap', token, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  // ── Locações ──────────────────────────────────────────────────────
  async getRentals(
    token: string,
    status: string = 'all'
  ): Promise<RentalItem[]> {
    const q = status ? `?status=${encodeURIComponent(status)}` : '';
    const res = await request<any>(`/rentals${q}`, token);
    const list = Array.isArray(res) ? res : res.rentals ?? res.data ?? [];
    return list.map(normalizeRental);
  },

  // ── Compartilhamento de Localização ───────────────────────────────
  async createShareLink(
    token: string,
    payload: { vehicle_id: string | number; hours: 1 | 24 | 168; allow_block?: boolean }
  ): Promise<ShareResponse> {
    return request<ShareResponse>('/share', token, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async getShareLinks(token: string): Promise<ShareLink[]> {
    const raw = await request<any>('/share', token);
    const links = raw?.links ?? (Array.isArray(raw) ? raw : []);
    return links;
  },

  async deleteShareLink(token: string, id: string | number): Promise<void> {
    await request<any>(`/share?id=${encodeURIComponent(id)}`, token, {
      method: 'DELETE',
    });
  },

  // ── Foto do Veículo (upload/substituição/remoção/renovação) ──────
  async uploadVehiclePhoto(
    token: string,
    vehicleId: string | number,
    asset: { uri: string; mimeType?: string | null; fileName?: string | null }
  ): Promise<VehicleMediaResponse> {
    const form = new FormData();
    form.append('vehicle_id', String(vehicleId));
    form.append('file', {
      uri: asset.uri,
      type: asset.mimeType || 'image/jpeg',
      name: asset.fileName || 'vehicle-photo.jpg',
    } as any);

    const url = `${API_BASE}/vehicle-photo`;
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: form,
    });

    if (res.status === 401) {
      try {
        await supabase.auth.signOut({ scope: 'local' });
      } catch {}
      if (onUnauthorizedCallback) {
        try {
          await onUnauthorizedCallback();
        } catch {}
      }
      throw new Error('Sessão expirada. Faça login novamente.');
    }

    if (!res.ok) {
      let msg = `Erro ${res.status} ao enviar foto.`;
      try {
        const j = await res.json();
        msg = j.error ?? j.message ?? msg;
      } catch {}
      throw new Error(msg);
    }

    return res.json();
  },

  async deleteVehiclePhoto(
    token: string,
    vehicleId: string | number
  ): Promise<VehicleMediaResponse> {
    return request<VehicleMediaResponse>(
      `/vehicle-photo?vehicle_id=${encodeURIComponent(String(vehicleId))}`,
      token,
      { method: 'DELETE' }
    );
  },

  async refreshVehiclePhoto(
    token: string,
    vehicleId: string | number
  ): Promise<VehicleMediaResponse> {
    return request<VehicleMediaResponse>(
      `/vehicle-photo?vehicle_id=${encodeURIComponent(String(vehicleId))}`,
      token
    );
  },

  getTtsAudioRequest(
    token: string,
    text: string,
    voice: 'aoede' | 'kore' | 'leda' | 'thalita' = 'aoede'
  ): { uri: string; headers: Record<string, string> } {
    const q = new URLSearchParams({ text, voice }).toString();
    return {
      uri: `${API_BASE}/tts?${q}`,
      headers: {
        Authorization: `Bearer ${token}`,
        ...APP_ID_HEADER,
      },
    };
  },
};
