import React, {
  useState,
  useEffect,
  useCallback,
  useMemo,
  useRef,
} from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
  TextInput,
  Image,
  Alert,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { ConfirmDialog, ConfirmDialogType } from '../../components/ConfirmDialog';
import {
  MapPin,
  Map,
  Search,
  Car,
  Lock,
  Unlock,
  X,
  Gauge,
  Clock,
  BatteryFull,
  BarChart2,
  AlertCircle,
  User,
  KeyRound,
  Plus,
} from 'lucide-react-native';
import { COLORS, FONTS, SIZES, FONT_SCALE } from '../../constants/theme';
import { useAuth } from '../../contexts/AuthContext';
import { useVehicleIcons, VehicleTypeIcon } from '../../contexts/VehicleIconContext';
import { api, Vehicle, VehicleMediaResponse } from '../../services/api';
import { VehiclePhotoBox } from '../../components/VehiclePhotoBox';
import { BillingBlockedCard, BillingBlockedInfo } from '../../components/BillingBlockedCard';

// ─── Tipos de filtro ──────────────────────────────────────────────────
type FilterKey = 'all' | 'moving' | 'stopped' | 'offline';

// ─── Helpers ──────────────────────────────────────────────────────────
function formatAge(secs: number): string {
  if (secs <= 0)        return 'agora';
  if (secs < 60)        return `há ${secs}s`;
  if (secs < 3600)      return `há ${Math.floor(secs / 60)} min`;
  if (secs < 86400)     return `há ${Math.floor(secs / 3600)}h`;
  return `há ${Math.floor(secs / 86400)}d`;
}

// ─── Barrinhas de Sinal (gsm_level 0–4) ──────────────────────────────
const BAR_HEIGHTS = [4, 7, 10, 13];

function SignalBars({ level }: { level: number }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 2, height: 14 }}>
      {BAR_HEIGHTS.map((h, i) => (
        <View
          key={i}
          style={{
            width: 2.5,
            height: h,
            borderRadius: 1,
            backgroundColor: i < level ? '#10B981' : '#D1D5DB',
          }}
        />
      ))}
    </View>
  );
}

// ─── Badge de Status ──────────────────────────────────────────────────
const STATUS_CONFIG = {
  moving:  { label: 'Em movimento', bg: '#DCFCE7', text: '#15803D' },
  stopped: { label: 'Parado',       bg: '#FEF3C7', text: '#B45309' },
  off:     { label: 'Desligado',    bg: '#FFF7ED', text: '#EA580C' },
  offline: { label: 'Offline',      bg: '#F3F4F6', text: '#6B7280' },
} as const;

function StatusBadge({ state }: { state: Vehicle['status']['state'] }) {
  const cfg = STATUS_CONFIG[state] ?? STATUS_CONFIG.offline;
  return (
    <View style={[badgeStyles.wrap, { backgroundColor: cfg.bg }]}>
      <View style={[badgeStyles.dot, { backgroundColor: cfg.text }]} />
      <Text
        style={[badgeStyles.text, { color: cfg.text }]}
        numberOfLines={1}
        maxFontSizeMultiplier={FONT_SCALE.compact}
      >
        {cfg.label}
      </Text>
    </View>
  );
}

const badgeStyles = StyleSheet.create({
  wrap: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  text: {
    fontFamily: FONTS.semiBold,
    fontSize: 11,
  },
});

// ─── Card de Veículo ──────────────────────────────────────────────────
interface CardProps {
  vehicle: Vehicle;
  index: number;
  token: string | null;
  onMediaUpdated: (vehicleId: string | number, media: VehicleMediaResponse) => void;
  onMap: () => void;
  onHistory: () => void;
  onBlock: () => void;
}

function VehicleCard({
  vehicle: v,
  index,
  token,
  onMediaUpdated,
  onMap,
  onHistory,
  onBlock,
}: CardProps) {
  const { status: s, position: p } = v;
  const { getIcon } = useVehicleIcons();
  const { width: screenWidth } = useWindowDimensions();
  const compactCard = screenWidth < 365;
  const iconType = getIcon(v.id);

  const address = v.address ?? p?.address;
  const lat = v.latitude ?? p?.lat;
  const lng = v.longitude ?? p?.lng;

  // Endereço completo para o balão
  let fullAddress = '';
  // Endereço curto: só rua, número e bairro (sem cidade, estado, CEP, país)
  let displayAddress = 'Sem localização';

  if (address && String(address).trim()) {
    fullAddress = String(address).trim();
    // Separa por vírgula; os 3 primeiros campos costumam ser rua, número, bairro
    const parts = fullAddress.split(',').map((p) => p.trim()).filter(Boolean);
    displayAddress = parts.slice(0, 3).join(', ');
  } else if (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    !isNaN(lat) &&
    !isNaN(lng) &&
    lat !== 0 &&
    lng !== 0
  ) {
    displayAddress = `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
    fullAddress = displayAddress;
  }

  const handleAddressPress = () => {
    if (fullAddress && fullAddress !== displayAddress) {
      Alert.alert('Endereço completo', fullAddress);
    }
  };

  return (
    <View>
      <View style={cardStyles.card}>
        {/* ── Linha Superior: Foto à esquerda | Info à direita ── */}
        <View style={cardStyles.topRow}>
          {/* Foto do Veículo */}
          <VehiclePhotoBox
            vehicle={v}
            token={token}
            containerStyle={compactCard ? [cardStyles.imgBox, cardStyles.imgBoxCompact] : cardStyles.imgBox}
            iconSize={compactCard ? 34 : 40}
            onMediaUpdated={onMediaUpdated}
          />

          {/* Coluna de informações à direita */}
          <View style={cardStyles.infoCol}>
            {/* Título: Placa em destaque + ícone do tipo de veículo */}
            <View style={cardStyles.plateRow}>
              <Text
                style={cardStyles.plate}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.82}
                maxFontSizeMultiplier={FONT_SCALE.normal}
              >
                {v.plate}
              </Text>
              <View style={cardStyles.typeIconPill}>
                <VehicleTypeIcon type={iconType} size={15} color="#4B5563" />
              </View>
            </View>

            {/* Subtítulo: title vindo da API (ex: Fiat Toro 2022) — SEM client_name */}
            <Text
              style={cardStyles.title}
              numberOfLines={1}
              maxFontSizeMultiplier={FONT_SCALE.normal}
            >
              {v.title || v.model}
            </Text>

            {/* Badge de status logo abaixo */}
            <View style={cardStyles.statusRow}>
              <StatusBadge state={s.state} />
            </View>

            {/* Endereço */}
            <TouchableOpacity
              style={cardStyles.addressRow}
              activeOpacity={fullAddress && fullAddress !== displayAddress ? 0.6 : 1}
              onPress={handleAddressPress}
            >
              <MapPin size={12} color="#6B7280" style={{ marginTop: 2, flexShrink: 0 }} />
              <Text
                style={cardStyles.addressText}
                numberOfLines={2}
                ellipsizeMode="tail"
                maxFontSizeMultiplier={FONT_SCALE.normal}
              >
                {displayAddress}
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* ── Motorista e Locação Atual ── */}
        {(v.current_driver || v.current_rental) && (
          <View style={cardStyles.metaWrap}>
            {v.current_driver && (
              <View style={cardStyles.metaRow}>
                <User size={13} color="#4B5563" />
                <Text
                  style={cardStyles.driverText}
                  numberOfLines={1}
                  maxFontSizeMultiplier={FONT_SCALE.normal}
                >
                  {v.current_driver.formatted}
                </Text>
              </View>
            )}
            {v.current_rental && (
              <View
                style={[
                  cardStyles.metaRow,
                  v.current_rental.late && cardStyles.metaRowLate,
                ]}
              >
                <KeyRound
                  size={13}
                  color={v.current_rental.late ? '#DC2626' : '#4B5563'}
                />
                <Text
                  style={[
                    cardStyles.rentalText,
                    v.current_rental.late && cardStyles.rentalTextLate,
                  ]}
                  numberOfLines={1}
                  maxFontSizeMultiplier={FONT_SCALE.normal}
                >
                  {v.current_rental.formatted}
                </Text>
              </View>
            )}
          </View>
        )}

        {/* ── Linha de 5 Caixinhas de Telemetria ── */}
        <View style={cardStyles.telemetryRow}>
          {/* 1. Sinal */}
          <View style={cardStyles.telemetryBox}>
            <SignalBars level={s.gsm_level} />
            <Text
              style={cardStyles.telemetryText}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.72}
              maxFontSizeMultiplier={FONT_SCALE.compact}
            >
              {s.gsm_label || 'Sem sinal'}
            </Text>
          </View>

          {/* 2. Bateria */}
          <View style={cardStyles.telemetryBox}>
            <BatteryFull size={15} color="#10B981" />
            <Text
              style={cardStyles.telemetryText}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.72}
              maxFontSizeMultiplier={FONT_SCALE.compact}
            >
              {s.battery_percent}%
            </Text>
          </View>

          {/* 3. Odômetro com ícone Gauge e texto odometer_label da API */}
          <View style={cardStyles.telemetryBox}>
            <Gauge size={15} color="#374151" />
            <Text
              style={cardStyles.telemetryText}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.72}
              maxFontSizeMultiplier={FONT_SCALE.compact}
            >
              {v.odometer_label}
            </Text>
          </View>

          {/* 4. Velocidade com ícone Gauge */}
          <View style={cardStyles.telemetryBox}>
            <Gauge size={15} color="#374151" />
            <Text
              style={cardStyles.telemetryText}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.72}
              maxFontSizeMultiplier={FONT_SCALE.compact}
            >
              {p.speed_kmh} km/h
            </Text>
          </View>

          {/* 5. Tempo */}
          <View style={cardStyles.telemetryBox}>
            <Clock size={15} color="#6B7280" />
            <Text
              style={cardStyles.telemetryText}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.72}
              maxFontSizeMultiplier={FONT_SCALE.compact}
            >
              {formatAge(s.position_age_sec)}
            </Text>
          </View>
        </View>

        {/* ── Botões de Ação (Mapa, Histórico, Bloquear) ── */}
        <View style={cardStyles.actionsRow}>
          <TouchableOpacity
            style={cardStyles.actionBtnDefault}
            activeOpacity={0.75}
            onPress={onMap}
          >
            <Map size={15} color="#111827" style={{ flexShrink: 0 }} />
            <Text
              style={cardStyles.actionBtnText}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.75}
              maxFontSizeMultiplier={FONT_SCALE.compact}
            >
              Mapa
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={cardStyles.actionBtnDefault}
            activeOpacity={0.75}
            onPress={onHistory}
          >
            <BarChart2 size={15} color="#111827" style={{ flexShrink: 0 }} />
            <Text
              style={cardStyles.actionBtnText}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.75}
              maxFontSizeMultiplier={FONT_SCALE.compact}
            >
              Histórico
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              cardStyles.actionBtnBlock,
              s.blocked && cardStyles.actionBtnBlocked,
            ]}
            activeOpacity={0.75}
            onPress={onBlock}
          >
            {s.blocked ? (
              <Unlock size={15} color="#FFFFFF" style={{ flexShrink: 0 }} />
            ) : (
              <Lock size={15} color={COLORS.onPrimary} style={{ flexShrink: 0 }} />
            )}
            <Text
              style={[
                cardStyles.actionBtnBlockText,
                s.blocked && { color: '#FFFFFF' },
              ]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.75}
              maxFontSizeMultiplier={FONT_SCALE.compact}
            >
              {s.blocked ? 'Desbloquear' : 'Bloquear'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

const cardStyles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: '#F3F4F6',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 14,
  },
  imgBox: {
    width: 100,
    height: 75,
    justifyContent: 'center',
    alignItems: 'center',
    flexShrink: 0,
  },
  imgBoxCompact: {
    width: 84,
    height: 66,
  },
  img: {
    width: '100%',
    height: '100%',
  },
  infoCol: {
    flex: 1,
    minWidth: 0,
  },
  plateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    minWidth: 0,
  },
  plate: {
    fontFamily: FONTS.bold,
    fontSize: 20,
    lineHeight: 25,
    color: '#111827',
    letterSpacing: 0.4,
    flexShrink: 1,
  },
  typeIconPill: {
    width: 26,
    height: 26,
    borderRadius: 8,
    backgroundColor: '#F3F4F6',
    justifyContent: 'center',
    alignItems: 'center',
  },
  title: {
    fontFamily: FONTS.medium,
    fontSize: 13.5,
    color: '#4B5563',
    marginTop: 1,
    marginBottom: 5,
  },
  statusRow: {
    marginBottom: 5,
  },
  addressRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 4,
  },
  addressText: {
    fontFamily: FONTS.regular,
    fontSize: 11.5,
    color: '#6B7280',
    flex: 1,
    flexShrink: 1,
  },
  metaWrap: {
    backgroundColor: '#F9FAFB',
    borderRadius: 12,
    paddingVertical: 7,
    paddingHorizontal: 10,
    marginBottom: 12,
    gap: 4,
    borderWidth: 1,
    borderColor: '#F3F4F6',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  metaRowLate: {
    backgroundColor: '#FEE2E2',
    marginHorizontal: -6,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  driverText: {
    fontFamily: FONTS.medium,
    fontSize: 11.5,
    color: '#374151',
    flex: 1,
  },
  rentalText: {
    fontFamily: FONTS.medium,
    fontSize: 11.5,
    color: '#374151',
    flex: 1,
  },
  rentalTextLate: {
    color: '#DC2626',
    fontFamily: FONTS.bold,
  },
  telemetryRow: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: 14,
  },
  telemetryBox: {
    flex: 1,
    minWidth: 0,
    minHeight: 52,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 6,
    paddingHorizontal: 3,
    gap: 4,
  },
  telemetryText: {
    fontFamily: FONTS.medium,
    fontSize: 10,
    lineHeight: 13,
    color: '#1F2937',
    textAlign: 'center',
    width: '100%',
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  actionBtnDefault: {
    flex: 1,
    minWidth: 0,
    minHeight: 44,
    paddingHorizontal: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F3F4F6',
    borderRadius: 12,
    gap: 5,
  },
  actionBtnText: {
    fontFamily: FONTS.semiBold,
    fontSize: 13,
    color: '#111827',
    flexShrink: 1,
  },
  actionBtnBlock: {
    flex: 1.15,
    minWidth: 0,
    minHeight: 44,
    paddingHorizontal: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.primary,
    borderRadius: 12,
    gap: 5,
  },
  actionBtnBlocked: {
    backgroundColor: '#16A34A',
  },
  actionBtnBlockText: {
    fontFamily: FONTS.bold,
    fontSize: 13,
    color: COLORS.onPrimary,
    flexShrink: 1,
  },
});

// ─── Chip de Filtro ───────────────────────────────────────────────────
interface ChipProps {
  label: string;
  count: number;
  active: boolean;
  onPress: () => void;
}

function FilterChip({ label, count, active, onPress }: ChipProps) {
  return (
    <TouchableOpacity
      style={[chipStyles.chip, active && chipStyles.chipActive]}
      activeOpacity={0.75}
      onPress={onPress}
    >
      <Text
        style={[chipStyles.text, active && chipStyles.textActive]}
        numberOfLines={1}
        maxFontSizeMultiplier={FONT_SCALE.compact}
      >{`${label} ${count}`}</Text>
    </TouchableOpacity>
  );
}

const chipStyles = StyleSheet.create({
  chip: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 12,
    backgroundColor: '#1F2937',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  chipActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  text: {
    fontFamily: FONTS.medium,
    fontSize: 12,
    color: '#9CA3AF',
  },
  textActive: {
    color: COLORS.onPrimary,
    fontFamily: FONTS.bold,
  },
});

// ─── Tela Principal ───────────────────────────────────────────────────
export default function VehiclesScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { user, token, signOut } = useAuth();

  const [vehicles, setVehicles]       = useState<Vehicle[]>([]);
  const [loading, setLoading]         = useState(true);
  const [refreshing, setRefreshing]   = useState(false);
  const [error, setError]             = useState<string | null>(null);
  const [billingBlocked, setBillingBlocked] = useState<BillingBlockedInfo | null>(null);
  const [filter, setFilter]           = useState<FilterKey>('all');
  const [searchOpen, setSearchOpen]   = useState(false);
  const [query, setQuery]             = useState('');
  const [cmdLoadId, setCmdLoadId]     = useState<string | number | null>(null);
  const [greeting, setGreeting]       = useState<string | null>(null);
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

  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Nome de exibição do usuário para o cabeçalho ("Olá, Nome")
  const userName = useMemo(() => {
    const rawName =
      (user?.user_metadata as any)?.nickname ||
      (user?.user_metadata as any)?.first_name ||
      (user?.user_metadata as any)?.name ||
      (user?.email ? user.email.split('@')[0] : 'Motorista');
    return rawName.charAt(0).toUpperCase() + rawName.slice(1);
  }, [user]);

  // ── Busca de Veículos (atualiza lista ao puxar ou a cada 30s) ─────
  const fetchVehicles = useCallback(
    async (silent = false) => {
      if (!token) return;
      if (!silent) setLoading(true);
      try {
        setError(null);
        setBillingBlocked(null);
        const data = await api.getVehicles(token);
        setVehicles(data);
      } catch (err: any) {
        if (err.message?.includes('401')) { signOut(); return; }
        if (err?.code === 'billing_blocked' || err?.status === 402 || err?.message === 'billing_blocked') {
          setVehicles([]);
          setBillingBlocked({
            message: err?.message,
            paymentUrl: err?.paymentUrl ?? null,
            supportPhone: err?.supportPhone ?? null,
            supportEmail: err?.supportEmail ?? null,
            companyName: err?.companyName ?? null,
          });
          setError(null);
        } else if (!silent) {
          setError(err.message ?? 'Erro ao carregar veículos.');
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [token, signOut]
  );

  // ── Saudação do perfil ────────────────────────────────────────────
  const fetchGreeting = useCallback(async () => {
    if (!token) return;
    try {
      const profile = await api.getProfile(token);
      if (profile.greeting) setGreeting(profile.greeting);
      const hasPendingKm =
        Array.isArray(profile.vehicles_pending_km) &&
        profile.vehicles_pending_km.length > 0;
      if (profile.onboarding_required || profile.needs_nickname || hasPendingKm) {
        router.push('/onboarding' as any);
      }
    } catch {}
  }, [token, router]);

  useEffect(() => {
    fetchVehicles();
    fetchGreeting();
    // Auto-refresh 30s conforme especificação
    intervalRef.current = setInterval(() => fetchVehicles(true), 30_000);
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [fetchVehicles, fetchGreeting]);

  // ── Contagens dos chips ───────────────────────────────────────────
  const counts = useMemo(() => {
    const moving  = vehicles.filter((v) => v.status.state === 'moving').length;
    const stopped = vehicles.filter(
      (v) => v.status.state === 'stopped' || v.status.state === 'off'
    ).length;
    const offline = vehicles.filter((v) => v.status.state === 'offline').length;
    return { all: vehicles.length, moving, stopped, offline };
  }, [vehicles]);

  // ── Filtros + busca ───────────────────────────────────────────────
  const filtered = useMemo(() => {
    return vehicles.filter((v) => {
      const matchFilter =
        filter === 'all'
          ? true
          : filter === 'moving'
          ? v.status.state === 'moving'
          : filter === 'stopped'
          ? v.status.state === 'stopped' || v.status.state === 'off'
          : v.status.state === 'offline';

      const q = query.toLowerCase().trim();
      const matchSearch =
        !q ||
        v.plate.toLowerCase().includes(q) ||
        (v.title?.toLowerCase().includes(q) ?? false) ||
        v.model.toLowerCase().includes(q);

      return matchFilter && matchSearch;
    });
  }, [vehicles, filter, query]);

  // ── Bloquear com confirmação ──────────────────────────────────────
  const handleBlock = (vehicle: Vehicle) => {
    if (!token) return;
    const isBlocked = vehicle.status.blocked;
    const type: ConfirmDialogType = isBlocked ? 'desbloquear' : 'bloquear';
    const title = isBlocked ? 'Desbloquear veículo?' : 'Bloquear veículo?';
    const description = isBlocked
      ? `O veículo ${vehicle.plate} poderá ser ligado novamente.`
      : `O veículo ${vehicle.plate} será bloqueado e não poderá ser ligado.`;
    const action = isBlocked ? 'unblock' : 'block';

    setConfirmDialog({
      visible: true,
      type,
      title,
      description,
      confirmText: isBlocked ? 'Desbloquear' : 'Bloquear',
      onConfirm: async () => {
        setCmdLoadId(vehicle.id);
        try {
          await api.sendCommand(token, {
            vehicle_id: vehicle.id,
            type: action,
            action,
            raw: vehicle.raw,
          });
          await fetchVehicles(true);
        } finally {
          setCmdLoadId(null);
        }
      },
    });
  };

  // ── Render ────────────────────────────────────────────────────────
  return (
    <View style={styles.container}>
      {/* ─── Cabeçalho Escuro Superior (idêntico à imagem de referência) ─── */}
      <View style={[styles.header, { paddingTop: Math.max(insets.top, 16) + 6 }]}>
        <View style={styles.headerTopRow}>
          <View style={styles.greetingWrap}>
            <Text
              style={styles.greetingTitle}
              numberOfLines={2}
              adjustsFontSizeToFit
              minimumFontScale={0.85}
              maxFontSizeMultiplier={FONT_SCALE.normal}
            >
              {greeting ? greeting : `Olá, ${userName}`}
            </Text>
            <Text
              style={styles.greetingSubtitle}
              numberOfLines={2}
              maxFontSizeMultiplier={FONT_SCALE.normal}
            >
              Acompanhe seus veículos em tempo real.
            </Text>
          </View>

          {/* Avatar com ícone de usuário */}
          <TouchableOpacity
            style={styles.avatarBtn}
            activeOpacity={0.8}
            onPress={() => router.push('/(tabs)/settings')}
          >
            <User size={20} color="#FFFFFF" />
          </TouchableOpacity>
        </View>

        {/* Barra de busca expandida */}
        {searchOpen && (
          <View style={styles.searchBar}>
            <Search size={16} color="#9CA3AF" />
            <TextInput
              style={styles.searchInput}
              placeholder="Buscar por placa ou modelo..."
              placeholderTextColor="#9CA3AF"
              value={query}
              onChangeText={setQuery}
              autoFocus
            />
            {query ? (
              <TouchableOpacity onPress={() => setQuery('')}>
                <X size={15} color="#9CA3AF" />
              </TouchableOpacity>
            ) : null}
          </View>
        )}
      </View>

      {/* ─── Linha de Título: "Meus veículos" + Botão "+ Adicionar" ─── */}
      <View style={styles.sectionHeaderRow}>
        <Text
          style={styles.sectionTitle}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.78}
          maxFontSizeMultiplier={FONT_SCALE.normal}
        >
          Meus veículos
        </Text>

        <View style={styles.sectionActions}>
          <TouchableOpacity
            style={styles.searchIconBtn}
            activeOpacity={0.7}
            onPress={() => {
              setSearchOpen(!searchOpen);
              if (searchOpen) setQuery('');
            }}
          >
            {searchOpen ? (
              <X size={19} color="#374151" />
            ) : (
              <Search size={19} color="#374151" />
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.addBtn}
            activeOpacity={0.85}
            onPress={() => router.push('/onboarding' as any)}
          >
            <Plus size={15} color={COLORS.onPrimary} strokeWidth={2.5} />
            <Text
              style={styles.addBtnText}
              numberOfLines={1}
              maxFontSizeMultiplier={FONT_SCALE.compact}
            >
              Adicionar
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* ─── Chips de Filtro (rolagem horizontal para nunca cortar) ─── */}
      <View style={styles.chipsOuter}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipsWrap}
        >
          {(
            [
              { key: 'all',     label: 'Todos' },
              { key: 'moving',  label: 'Movendo' },
              { key: 'stopped', label: 'Parados' },
              { key: 'offline', label: 'Offline' },
            ] as { key: FilterKey; label: string }[]
          ).map(({ key, label }) => (
            <FilterChip
              key={key}
              label={label}
              count={counts[key]}
              active={filter === key}
              onPress={() => setFilter(key)}
            />
          ))}
        </ScrollView>
      </View>

      {/* ─── Lista ─── */}
      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={COLORS.primary} />
          <Text style={styles.loadingText}>Carregando veículos…</Text>
        </View>
      ) : billingBlocked ? (
        <BillingBlockedCard
          info={billingBlocked}
          onViewInvoices={() => router.push('/(tabs)/invoices')}
          onRetry={() => fetchVehicles()}
        />
      ) : error ? (
        <View style={styles.center}>
          <AlertCircle size={44} color="#EF4444" />
          <Text style={styles.errorTitle}>Falha ao carregar</Text>
          <Text style={styles.errorDesc}>{error}</Text>
          <TouchableOpacity
            style={styles.retryBtn}
            onPress={() => fetchVehicles()}
            activeOpacity={0.8}
          >
            <Text style={styles.retryBtnText}>Tentar novamente</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(item) => String(item.id)}
          renderItem={({ item, index }) => (
            <VehicleCard
              vehicle={item}
              index={index}
              token={token}
              onMediaUpdated={(vehicleId, media) =>
                setVehicles((prev) =>
                  prev.map((curr) =>
                    String(curr.id) === String(vehicleId)
                      ? {
                          ...curr,
                          image_url: media.image_url,
                          image_source: media.image_source,
                          has_custom_photo: media.has_custom_photo,
                          image_updated_at: media.image_updated_at,
                          image_expires_at: media.image_expires_at,
                          image_attribution: media.image_attribution,
                        }
                      : curr
                  )
                )
              }
              onMap={() =>
                router.push({
                  pathname: '/vehicle/[id]',
                  params: {
                    id: String(item.id),
                    initial_anchor_active: String(Boolean(item.anchor_active)),
                  },
                })
              }
              onHistory={() => router.push(`/vehicle/${item.id}/history`)}
              onBlock={() => handleBlock(item)}
            />
          )}
          contentContainerStyle={[
            styles.list,
            { paddingBottom: SIZES.screenPaddingBottom },
          ]}
          ItemSeparatorComponent={() => <View style={{ height: 14 }} />}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => { setRefreshing(true); fetchVehicles(); }}
              tintColor={COLORS.primary}
              colors={[COLORS.primary]}
            />
          }
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <Car size={56} color="#D1D5DB" />
              <Text style={styles.emptyTitle}>Nenhum veículo encontrado</Text>
              <Text style={styles.emptyDesc}>
                {query
                  ? 'Nenhum resultado para a busca.'
                  : 'Nenhum veículo neste filtro.'}
              </Text>
            </View>
          }
        />
      )}

      {/* Diálogo de confirmação personalizado */}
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
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8F9FA',
  },
  header: {
    backgroundColor: '#0B0B0B',
    paddingHorizontal: 20,
    paddingBottom: 18,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    zIndex: 10,
  },
  headerTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  greetingWrap: {
    flex: 1,
    minWidth: 0,
    paddingRight: 12,
  },
  greetingTitle: {
    fontFamily: FONTS.bold,
    fontSize: 22,
    color: '#FFFFFF',
    lineHeight: 28,
  },
  greetingSubtitle: {
    fontFamily: FONTS.regular,
    fontSize: 13,
    lineHeight: 18,
    color: '#9CA3AF',
    marginTop: 2,
  },
  avatarBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#27272A',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1F2937',
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 42,
    gap: 8,
    marginTop: 14,
  },
  searchInput: {
    flex: 1,
    fontFamily: FONTS.regular,
    fontSize: 14,
    color: '#FFFFFF',
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 18,
    paddingBottom: 10,
  },
  sectionTitle: {
    flex: 1,
    minWidth: 0,
    fontFamily: FONTS.bold,
    fontSize: 22,
    lineHeight: 28,
    color: '#111827',
  },
  sectionActions: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 0,
    gap: 8,
  },
  searchIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#E5E7EB',
    justifyContent: 'center',
    alignItems: 'center',
  },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.primary,
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 4,
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 2,
  },
  addBtnText: {
    fontFamily: FONTS.bold,
    fontSize: 13,
    color: COLORS.onPrimary,
  },
  chipsOuter: {
    paddingBottom: 12,
  },
  chipsWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
  },
  list: {
    paddingHorizontal: 16,
    paddingTop: 4,
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 32,
  },
  loadingText: {
    fontFamily: FONTS.medium,
    fontSize: 14,
    color: '#6B7280',
  },
  errorTitle: {
    fontFamily: FONTS.bold,
    fontSize: 18,
    color: COLORS.black,
  },
  errorDesc: {
    fontFamily: FONTS.regular,
    fontSize: 13,
    color: '#6B7280',
    textAlign: 'center',
  },
  retryBtn: {
    backgroundColor: COLORS.primary,
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 12,
    marginTop: 4,
  },
  retryBtnText: {
    fontFamily: FONTS.bold,
    fontSize: 14,
    color: COLORS.onPrimary,
  },
  emptyBox: {
    alignItems: 'center',
    paddingVertical: 60,
    gap: 10,
  },
  emptyTitle: {
    fontFamily: FONTS.bold,
    fontSize: 18,
    color: COLORS.black,
  },
  emptyDesc: {
    fontFamily: FONTS.regular,
    fontSize: 13,
    color: '#6B7280',
    textAlign: 'center',
  },
});
