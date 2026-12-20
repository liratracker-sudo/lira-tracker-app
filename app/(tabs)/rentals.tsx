import React, { useState, useEffect, useCallback, useMemo } from 'react';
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
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import {
  KeyRound,
  Search,
  X,
  User,
  Calendar,
  Clock,
  Gauge,
  CalendarRange,
  AlertCircle,
  CheckCircle2,
  Check,
  RotateCcw,
} from 'lucide-react-native';
import { COLORS, FONTS, SIZES, FONT_SCALE } from '../../constants/theme';
import { useAuth } from '../../contexts/AuthContext';
import { api, RentalItem } from '../../services/api';

type FilterStatus = 'all' | 'active' | 'late' | 'returned';

export default function RentalsScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { token, signOut, hasActiveRentals } = useAuth();

  useEffect(() => {
    if (hasActiveRentals === false) {
      router.replace('/(tabs)/vehicles');
    }
  }, [hasActiveRentals, router]);

  const [rentals, setRentals] = useState<RentalItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<FilterStatus>('all');
  const [search, setSearch] = useState('');

  const fetchRentals = useCallback(async () => {
    if (!token) return;
    try {
      setError(null);
      // Sempre busca com status=all para incluir todas e permitir filtragem rápida
      const data = await api.getRentals(token, 'all');
      setRentals(data);
    } catch (err: any) {
      if (err.message?.includes('401')) {
        signOut();
        return;
      }
      setError(err.message || 'Erro ao carregar locações.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [token, signOut]);

  useEffect(() => {
    fetchRentals();
  }, [fetchRentals]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    fetchRentals();
  }, [fetchRentals]);

  // Contadores para o cabeçalho e filtros
  const counts = useMemo(() => {
    return {
      all: rentals.length,
      active: rentals.filter((r) => r.status === 'active').length,
      late: rentals.filter((r) => r.status === 'late').length,
      returned: rentals.filter((r) => r.status === 'returned').length,
    };
  }, [rentals]);

  // Lista filtrada por status e termo de busca
  const filteredRentals = useMemo(() => {
    return rentals.filter((item) => {
      // Filtro por status
      if (filter !== 'all' && item.status !== filter) {
        return false;
      }

      // Filtro por busca (placa ou locatário)
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const matchPlate = item.plate.toLowerCase().includes(q);
        const matchRenter = item.renter_name.toLowerCase().includes(q);
        const matchModel = (item.vehicle_model || '').toLowerCase().includes(q);
        return matchPlate || matchRenter || matchModel;
      }

      return true;
    });
  }, [rentals, filter, search]);

  const renderRentalCard = ({ item }: { item: RentalItem }) => {
    const isLate = item.status === 'late';
    const isActive = item.status === 'active';
    const isReturned = item.status === 'returned';

    let badgeBg = '#DCFCE7';
    let badgeText = '#15803D';
    let StatusIcon = CheckCircle2;

    if (isLate) {
      badgeBg = '#FEE2E2';
      badgeText = '#DC2626';
      StatusIcon = AlertCircle;
    } else if (isReturned) {
      badgeBg = '#F3F4F6';
      badgeText = '#6B7280';
      StatusIcon = Check;
    }

    return (
      <View style={[styles.card, isLate && styles.cardLate]}>
        {/* Topo do card: Placa + Modelo + Status */}
        <View style={styles.cardHeader}>
          <View style={styles.cardIconBox}>
            <KeyRound size={22} color={isLate ? '#DC2626' : COLORS.black} />
          </View>

          <View style={styles.cardHeaderInfo}>
            <Text style={styles.plateText}>{item.plate}</Text>
            {item.vehicle_model ? (
              <Text style={styles.modelText} numberOfLines={1}>
                {item.vehicle_model}
              </Text>
            ) : null}
          </View>

          <View style={[styles.statusBadge, { backgroundColor: badgeBg }]}>
            <StatusIcon size={14} color={badgeText} strokeWidth={2.5} />
            <Text style={[styles.statusBadgeText, { color: badgeText }]}>
              {item.status_label}
            </Text>
          </View>
        </View>

        {/* Linha do Locatário */}
        <View style={styles.renterRow}>
          <User size={15} color="#4B5563" />
          <Text style={styles.renterLabel}>Locatário:</Text>
          <Text style={styles.renterName} numberOfLines={1}>
            {item.renter_name}
          </Text>
        </View>

        {/* Grid de 4 caixas: Retirada, Devolução, Km Rodados, Dias */}
        <View style={styles.detailsGrid}>
          {/* 1. Retirada */}
          <View style={styles.detailBox}>
            <View style={styles.detailBoxHeader}>
              <Calendar size={13} color="#6B7280" />
              <Text style={styles.detailLabel}>Retirada</Text>
            </View>
            <Text style={styles.detailValue} numberOfLines={1}>
              {item.started_at_formatted}
            </Text>
          </View>

          {/* 2. Devolução Prevista */}
          <View style={[styles.detailBox, isLate && styles.detailBoxLate]}>
            <View style={styles.detailBoxHeader}>
              <Clock size={13} color={isLate ? '#DC2626' : '#6B7280'} />
              <Text style={[styles.detailLabel, isLate && styles.detailLabelLate]}>
                Devolução
              </Text>
            </View>
            <Text
              style={[styles.detailValue, isLate && styles.detailValueLate]}
              numberOfLines={1}
            >
              {item.expected_end_at_formatted}
            </Text>
          </View>

          {/* 3. Km Rodados */}
          <View style={styles.detailBox}>
            <View style={styles.detailBoxHeader}>
              <Gauge size={13} color="#6B7280" />
              <Text style={styles.detailLabel}>Km rodados</Text>
            </View>
            <Text style={styles.detailValue} numberOfLines={1}>
              {item.km_driven_label}
            </Text>
          </View>

          {/* 4. Dias */}
          <View style={styles.detailBox}>
            <View style={styles.detailBoxHeader}>
              <CalendarRange size={13} color="#6B7280" />
              <Text style={styles.detailLabel}>Duração</Text>
            </View>
            <Text style={styles.detailValue} numberOfLines={1}>
              {item.days_label}
            </Text>
          </View>
        </View>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      {/* ─── Cabeçalho Escuro Superior ─── */}
      <View
        style={[
          styles.header,
          { paddingTop: Math.max(insets.top, 16) + 8 },
        ]}
      >
        <Text style={styles.headerTitle} maxFontSizeMultiplier={FONT_SCALE.normal}>
          Locações
        </Text>
        <Text style={styles.headerSubtitle} maxFontSizeMultiplier={FONT_SCALE.normal}>
          Contratos e status de veículos alugados
        </Text>

        {/* Totalizadores de Status */}
        <View style={styles.summaryRow}>
          <TouchableOpacity
            style={styles.summaryStat}
            activeOpacity={0.8}
            onPress={() => setFilter('all')}
          >
            <Text style={styles.summaryStatNumber} maxFontSizeMultiplier={FONT_SCALE.compact}>
              {counts.all}
            </Text>
            <Text style={styles.summaryStatLabel} numberOfLines={1} maxFontSizeMultiplier={FONT_SCALE.compact}>
              Total
            </Text>
          </TouchableOpacity>

          <View style={styles.summaryDivider} />

          <TouchableOpacity
            style={styles.summaryStat}
            activeOpacity={0.8}
            onPress={() => setFilter('active')}
          >
            <Text
              style={[styles.summaryStatNumber, { color: '#10B981' }]}
              maxFontSizeMultiplier={FONT_SCALE.compact}
            >
              {counts.active}
            </Text>
            <Text style={styles.summaryStatLabel} numberOfLines={1} maxFontSizeMultiplier={FONT_SCALE.compact}>
              Ativas
            </Text>
          </TouchableOpacity>

          <View style={styles.summaryDivider} />

          <TouchableOpacity
            style={styles.summaryStat}
            activeOpacity={0.8}
            onPress={() => setFilter('late')}
          >
            <Text
              style={[styles.summaryStatNumber, { color: '#EF4444' }]}
              maxFontSizeMultiplier={FONT_SCALE.compact}
            >
              {counts.late}
            </Text>
            <Text style={styles.summaryStatLabel} numberOfLines={1} maxFontSizeMultiplier={FONT_SCALE.compact}>
              Atrasadas
            </Text>
          </TouchableOpacity>

          <View style={styles.summaryDivider} />

          <TouchableOpacity
            style={styles.summaryStat}
            activeOpacity={0.8}
            onPress={() => setFilter('returned')}
          >
            <Text
              style={[styles.summaryStatNumber, { color: '#9CA3AF' }]}
              maxFontSizeMultiplier={FONT_SCALE.compact}
            >
              {counts.returned}
            </Text>
            <Text style={styles.summaryStatLabel} numberOfLines={1} maxFontSizeMultiplier={FONT_SCALE.compact}>
              Devolvidas
            </Text>
          </TouchableOpacity>
        </View>

        {/* Barra de Busca */}
        <View style={styles.searchBar}>
          <Search size={18} color="#9CA3AF" />
          <TextInput
            style={styles.searchInput}
            placeholder="Buscar por placa ou locatário..."
            placeholderTextColor="#6B7280"
            value={search}
            onChangeText={setSearch}
            autoCapitalize="none"
            autoCorrect={false}
          />
          {search.length > 0 && (
            <TouchableOpacity onPress={() => setSearch('')}>
              <X size={18} color="#9CA3AF" />
            </TouchableOpacity>
          )}
        </View>

        {/* Chips de Filtro */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRow}
        >
          {(
            [
              { key: 'all', label: 'Todas', count: counts.all },
              { key: 'active', label: 'Ativas', count: counts.active },
              { key: 'late', label: 'Atrasadas', count: counts.late },
              { key: 'returned', label: 'Devolvidas', count: counts.returned },
            ] as const
          ).map((chip) => {
            const isSelected = filter === chip.key;
            return (
              <TouchableOpacity
                key={chip.key}
                style={[
                  styles.filterChip,
                  isSelected && styles.filterChipActive,
                  chip.key === 'late' && isSelected && styles.filterChipLateActive,
                ]}
                activeOpacity={0.8}
                onPress={() => setFilter(chip.key)}
              >
                <Text
                  style={[
                    styles.filterChipText,
                    isSelected && styles.filterChipTextActive,
                    chip.key === 'late' && isSelected && { color: '#FFFFFF' },
                  ]}
                  numberOfLines={1}
                  maxFontSizeMultiplier={FONT_SCALE.compact}
                >
                  {chip.label} ({chip.count})
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {/* ─── Conteúdo ─── */}
      {loading ? (
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color={COLORS.primary} />
          <Text style={styles.loadingText}>Carregando locações...</Text>
        </View>
      ) : error ? (
        <View style={styles.centerContainer}>
          <AlertCircle size={44} color="#DC2626" />
          <Text style={styles.errorTitle}>Erro ao carregar</Text>
          <Text style={styles.errorDescription}>{error}</Text>
          <TouchableOpacity
            style={styles.retryButton}
            activeOpacity={0.85}
            onPress={() => {
              setLoading(true);
              fetchRentals();
            }}
          >
            <RotateCcw size={16} color={COLORS.onPrimary} />
            <Text style={styles.retryButtonText}>Tentar novamente</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={filteredRentals}
          keyExtractor={(item) => String(item.id)}
          renderItem={renderRentalCard}
          contentContainerStyle={[
            styles.listContent,
            { paddingBottom: SIZES.screenPaddingBottom },
          ]}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={COLORS.primary}
              colors={[COLORS.primary]}
            />
          }
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <KeyRound size={48} color="#9CA3AF" strokeWidth={1.5} />
              <Text style={styles.emptyTitle}>
                {search ? 'Nenhum resultado' : 'Nenhuma locação'}
              </Text>
              <Text style={styles.emptySubtitle}>
                {search
                  ? `Não encontramos locações correspondentes a "${search}".`
                  : filter === 'all'
                  ? 'Nenhum contrato de locação registrado no momento.'
                  : `Nenhuma locação com status "${filter}".`}
              </Text>
            </View>
          }
        />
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
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
  },
  headerTitle: {
    fontFamily: FONTS.bold,
    fontSize: 26,
    color: COLORS.textWhite,
    marginBottom: 2,
  },
  headerSubtitle: {
    fontFamily: FONTS.regular,
    fontSize: 13,
    color: '#9CA3AF',
    marginBottom: 14,
  },
  summaryRow: {
    flexDirection: 'row',
    backgroundColor: '#18181B',
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    marginBottom: 12,
  },
  summaryStat: {
    flex: 1,
    alignItems: 'center',
  },
  summaryStatNumber: {
    fontFamily: FONTS.extraBold,
    fontSize: 20,
    color: COLORS.textWhite,
  },
  summaryStatLabel: {
    fontFamily: FONTS.medium,
    fontSize: 11,
    color: '#9CA3AF',
    marginTop: 2,
  },
  summaryDivider: {
    width: 1,
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#18181B',
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 42,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    gap: 8,
    marginBottom: 12,
  },
  searchInput: {
    flex: 1,
    color: COLORS.textWhite,
    fontFamily: FONTS.regular,
    fontSize: 13.5,
  },
  filterRow: {
    flexDirection: 'row',
    gap: 8,
  },
  filterChip: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterChipActive: {
    backgroundColor: COLORS.primary,
  },
  filterChipLateActive: {
    backgroundColor: '#DC2626',
  },
  filterChipText: {
    fontFamily: FONTS.semiBold,
    fontSize: 11.5,
    color: '#9CA3AF',
  },
  filterChipTextActive: {
    color: COLORS.onPrimary,
    fontFamily: FONTS.bold,
  },
  listContent: {
    padding: 16,
    gap: 12,
  },
  card: {
    backgroundColor: COLORS.card,
    borderRadius: SIZES.cardRadius,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  cardLate: {
    borderColor: '#FECACA',
    backgroundColor: '#FFFBFB',
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 10,
  },
  cardIconBox: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#F3F4F6',
    justifyContent: 'center',
    alignItems: 'center',
  },
  cardHeaderInfo: {
    flex: 1,
  },
  plateText: {
    fontFamily: FONTS.extraBold,
    fontSize: 17,
    color: COLORS.black,
    letterSpacing: 0.5,
  },
  modelText: {
    fontFamily: FONTS.regular,
    fontSize: 12.5,
    color: '#6B7280',
    marginTop: 1,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 10,
  },
  statusBadgeText: {
    fontFamily: FONTS.semiBold,
    fontSize: 12,
  },
  renterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F9FAFB',
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 10,
    marginBottom: 12,
    gap: 6,
  },
  renterLabel: {
    fontFamily: FONTS.medium,
    fontSize: 12,
    color: '#6B7280',
  },
  renterName: {
    fontFamily: FONTS.bold,
    fontSize: 13,
    color: '#111827',
    flex: 1,
  },
  detailsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  detailBox: {
    flex: 1,
    minWidth: '46%',
    backgroundColor: '#F9FAFB',
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: '#F3F4F6',
  },
  detailBoxLate: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FEE2E2',
  },
  detailBoxHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: 4,
  },
  detailLabel: {
    fontFamily: FONTS.medium,
    fontSize: 11,
    color: '#6B7280',
  },
  detailLabelLate: {
    color: '#DC2626',
  },
  detailValue: {
    fontFamily: FONTS.bold,
    fontSize: 13,
    color: COLORS.black,
  },
  detailValueLate: {
    color: '#DC2626',
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 32,
  },
  loadingText: {
    fontFamily: FONTS.medium,
    fontSize: 14,
    color: '#6B7280',
    marginTop: 12,
  },
  errorTitle: {
    fontFamily: FONTS.bold,
    fontSize: 18,
    color: COLORS.black,
    marginTop: 14,
    marginBottom: 6,
  },
  errorDescription: {
    fontFamily: FONTS.regular,
    fontSize: 13,
    color: '#6B7280',
    textAlign: 'center',
    marginBottom: 20,
  },
  emptyContainer: {
    alignItems: 'center',
    paddingVertical: 50,
    paddingHorizontal: 24,
  },
  emptyTitle: {
    fontFamily: FONTS.bold,
    fontSize: 18,
    color: COLORS.black,
    marginTop: 16,
    marginBottom: 6,
  },
  emptySubtitle: {
    fontFamily: FONTS.regular,
    fontSize: 13,
    color: '#6B7280',
    textAlign: 'center',
    lineHeight: 18,
  },
  retryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.primary,
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 12,
    gap: 8,
  },
  retryButtonText: {
    fontFamily: FONTS.bold,
    fontSize: 14,
    color: COLORS.onPrimary,
  },
});
