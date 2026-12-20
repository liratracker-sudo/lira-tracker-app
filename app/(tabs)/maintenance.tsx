import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
  Modal,
  TextInput,
  ScrollView,
} from 'react-native';
import { ConfirmDialog, ConfirmDialogType } from '../../components/ConfirmDialog';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Wrench,
  ChevronDown,
  ChevronUp,
  ChevronRight,
  Droplets,
  CircleDot,
  Disc,
  AlertCircle,
  Plus,
  Check,
  Trash2,
  CheckCircle2,
  X,
  Car,
  Clock,
} from 'lucide-react-native';
import { COLORS, FONTS, SIZES, FONT_SCALE } from '../../constants/theme';
import { useAuth } from '../../contexts/AuthContext';
import { useVehicleIcons, VehicleTypeIcon } from '../../contexts/VehicleIconContext';
import { api, Vehicle, MaintenanceItem, MaintenanceRecord } from '../../services/api';

function getMaintenanceIcon(type: string) {
  const t = type.toLowerCase();
  if (t === 'oil' || t === 'oleo' || t.includes('óleo')) {
    return <Droplets size={22} color="#B45309" />;
  }
  if (t === 'tires' || t === 'pneus' || t.includes('pneu')) {
    return <CircleDot size={22} color="#15803D" />;
  }
  if (t === 'brakes' || t === 'freios' || t.includes('freio')) {
    return <Disc size={22} color="#DC2626" />;
  }
  return <Wrench size={22} color="#6B7280" />;
}

function getMaintenanceIconBg(type: string): string {
  const t = type.toLowerCase();
  if (t === 'oil' || t === 'oleo' || t.includes('óleo')) return '#FEF3C7';
  if (t === 'tires' || t === 'pneus' || t.includes('pneu')) return '#DCFCE7';
  if (t === 'brakes' || t === 'freios' || t.includes('freio')) return '#FEE2E2';
  return '#F3F4F6';
}

export default function MaintenanceScreen() {
  const insets = useSafeAreaInsets();
  const { token, signOut } = useAuth();
  const { getIcon } = useVehicleIcons();

  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [selectedVehicle, setSelectedVehicle] = useState<Vehicle | null>(null);
  const [selectorOpen, setSelectorOpen] = useState(false);

  const [activeTab, setActiveTab] = useState<'plans' | 'records'>('plans');
  const [maintenanceItems, setMaintenanceItems] = useState<MaintenanceItem[]>([]);
  const [maintenanceRecords, setMaintenanceRecords] = useState<MaintenanceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Modal para criar novo plano
  const [modalNewOpen, setModalNewOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newInterval, setNewInterval] = useState('10000');
  const [newWarnKm, setNewWarnKm] = useState('');
  const [newLastDoneKm, setNewLastDoneKm] = useState('');
  const [newIntervalMonths, setNewIntervalMonths] = useState('');
  const [newType, setNewType] = useState<'oil' | 'tires' | 'brakes' | 'general'>('oil');
  const [submitting, setSubmitting] = useState(false);

  // Modal de Ação do Plano (concluir / excluir)
  const [selectedPlan, setSelectedPlan] = useState<MaintenanceItem | null>(null);

  const [confirmDialog, setConfirmDialog] = useState<{
    visible: boolean;
    type: ConfirmDialogType;
    title: string;
    description: string;
    confirmText?: string;
    singleButton?: boolean;
    onConfirm?: () => Promise<void>;
  }>({
    visible: false,
    type: 'apagar',
    title: '',
    description: '',
  });

  const fetchData = useCallback(async () => {
    if (!token) return;
    try {
      setError(null);
      const veh = await api.getVehicles(token);
      setVehicles(veh);

      const target = selectedVehicle
        ? veh.find((v) => String(v.id) === String(selectedVehicle.id)) || veh[0]
        : veh[0];

      if (target) {
        setSelectedVehicle(target);
        const res = await api.getMaintenanceData(token, target.id);
        setMaintenanceItems(res.plans);
        setMaintenanceRecords(res.records);
      } else {
        setMaintenanceItems([]);
        setMaintenanceRecords([]);
      }
    } catch (err: any) {
      if (err.message?.includes('401')) {
        signOut();
        return;
      }
      setError(err.message || 'Erro ao carregar manutenções.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [token, selectedVehicle?.id, signOut]);

  useEffect(() => {
    fetchData();
  }, []);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    fetchData();
  }, [fetchData]);

  const handleSelectVehicle = async (vehicle: Vehicle) => {
    setSelectorOpen(false);
    setSelectedVehicle(vehicle);
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.getMaintenanceData(token, vehicle.id);
      setMaintenanceItems(res.plans);
      setMaintenanceRecords(res.records);
    } catch (err: any) {
      setError(err.message || 'Erro ao carregar manutenções.');
    } finally {
      setLoading(false);
    }
  };

  const parseNumOrNull = (val: string): number | null => {
    if (!val || !val.trim()) return null;
    const n = Number(val.trim().replace(',', '.'));
    return isNaN(n) ? null : n;
  };

  // Salvar novo plano via POST /maintenance { action: "save_plan" }
  const handleSavePlan = async () => {
    if (!token || !selectedVehicle) return;
    if (!newTitle.trim()) {
      setConfirmDialog({
        visible: true,
        type: 'aviso',
        title: 'Atenção',
        description: 'Informe o nome do plano de manutenção.',
        singleButton: true,
      });
      return;
    }

    const interval_km = parseNumOrNull(newInterval);
    const warn_km = parseNumOrNull(newWarnKm);
    const last_done_km = parseNumOrNull(newLastDoneKm);
    const interval_months = parseNumOrNull(newIntervalMonths);

    setSubmitting(true);
    try {
      await api.saveMaintenancePlan(token, {
        vehicle_id: selectedVehicle.id,
        raw_vehicle: selectedVehicle.raw,
        title: newTitle.trim(),
        interval_km,
        warn_km,
        last_done_km,
        interval_months,
        type: newType,
      });

      setModalNewOpen(false);
      setNewTitle('');
      setNewInterval('10000');
      setNewWarnKm('');
      setNewLastDoneKm('');
      setNewIntervalMonths('');
      fetchData();

      setConfirmDialog({
        visible: true,
        type: 'sucesso',
        title: 'Sucesso!',
        description: 'Plano de manutenção salvo com sucesso.',
        singleButton: true,
      });
    } catch (e: any) {
      setConfirmDialog({
        visible: true,
        type: 'erro',
        title: 'Erro',
        description: e.message || 'Não foi possível salvar o plano.',
        singleButton: true,
      });
    } finally {
      setSubmitting(false);
    }
  };

  // Concluir plano via POST /maintenance { action: "complete_plan" }
  const handleCompletePlan = async (item: MaintenanceItem) => {
    if (!token || !selectedVehicle) return;
    try {
      await api.completeMaintenancePlan(token, {
        vehicle_id: selectedVehicle.id,
        plan_id: item.id,
        raw_vehicle: selectedVehicle.raw,
      });
      setSelectedPlan(null);
      fetchData();
      setConfirmDialog({
        visible: true,
        type: 'sucesso',
        title: 'Concluído!',
        description: `Manutenção "${item.title}" marcada como realizada.`,
        singleButton: true,
      });
    } catch (e: any) {
      setConfirmDialog({
        visible: true,
        type: 'erro',
        title: 'Erro',
        description: e.message || 'Falha ao concluir plano.',
        singleButton: true,
      });
    }
  };

  // Excluir plano via POST /maintenance { action: "delete_plan" }
  const handleDeletePlan = (item: MaintenanceItem) => {
    if (!token || !selectedVehicle) return;

    setConfirmDialog({
      visible: true,
      type: 'apagar',
      title: 'Apagar plano?',
      description: 'Esta ação não pode ser desfeita.',
      confirmText: 'Apagar',
      onConfirm: async () => {
        try {
          await api.deleteMaintenancePlan(token, {
            vehicle_id: selectedVehicle.id,
            plan_id: item.id,
            raw_vehicle: selectedVehicle.raw,
          });
          setSelectedPlan(null);
          await fetchData();
        } catch (e: any) {
          throw new Error(e.message || 'Falha ao excluir plano.');
        }
      },
    });
  };

  const renderMaintenanceCard = ({ item }: { item: MaintenanceItem }) => {
    const isOk = item.status === 'ok';
    const isWarning = item.status === 'warning';
    const isExpired = item.status === 'expired';

    const intervalKm = typeof item.interval_km === 'number' && !isNaN(item.interval_km) ? item.interval_km : 10000;
    const remainingKm = typeof item.remaining_km === 'number' && !isNaN(item.remaining_km) ? item.remaining_km : 1000;

    const progressPercent =
      intervalKm > 0
        ? Math.max(0, Math.min(1, 1 - remainingKm / intervalKm))
        : 1;

    // Cores da barra de progresso: verde em dia, amarela próxima, vermelha vencida
    const barColor = isOk ? '#10B981' : isWarning ? COLORS.orange : '#EF4444';
    const statusColor = isOk ? '#15803D' : isWarning ? '#B45309' : '#DC2626';

    const cleanTitle =
      item.title === 'Preios' ? 'Freios' : (item.title || 'Manutenção');

    return (
      <TouchableOpacity
        style={styles.maintenanceCard}
        activeOpacity={0.75}
        onPress={() => setSelectedPlan(item)}
      >
        <View style={styles.maintenanceCardTop}>
          <View style={styles.maintenanceLeftRow}>
            <View
              style={[
                styles.maintenanceIconBox,
                { backgroundColor: getMaintenanceIconBg(item.type || 'general') },
              ]}
            >
              {getMaintenanceIcon(item.type || 'general')}
            </View>

            <View style={styles.maintenanceTitleCol}>
              <Text style={styles.maintenanceTitle}>{cleanTitle}</Text>
              <Text style={styles.maintenanceSubtitle}>
                A cada {intervalKm.toLocaleString('pt-BR')} km
              </Text>
            </View>
          </View>

          <ChevronRight size={18} color="#9CA3AF" />
        </View>

        {/* Barra de Progresso */}
        <View style={styles.progressBarBg}>
          <View
            style={[
              styles.progressBarFill,
              {
                width: `${Math.round(progressPercent * 100)}%`,
                backgroundColor: barColor,
              },
            ]}
          />
        </View>

        {/* Rótulos: "Faltam X km" / "Em dia" / "Vencida" */}
        <View style={styles.progressLabels}>
          <Text style={[styles.statusLabel, { color: statusColor }]}>
            {item.status_label || 'Em dia'}
          </Text>
          <Text style={styles.intervalLabel}>
            {intervalKm.toLocaleString('pt-BR')} km
          </Text>
        </View>
      </TouchableOpacity>
    );
  };

  const renderHistoryCard = ({ item }: { item: MaintenanceRecord }) => {
    const isDone = item.status === 'done';
    const isInProgress = item.status === 'in_progress';

    const badgeBg = isDone ? '#DCFCE7' : isInProgress ? '#FEF3C7' : '#E0F2FE';
    const badgeTextColor = isDone ? '#15803D' : isInProgress ? '#B45309' : '#0369A1';

    return (
      <View style={styles.historyCard}>
        {/* Linha do Topo: OS #0002 e Etiqueta de Situação */}
        <View style={styles.historyCardTop}>
          <View style={styles.osBadgeWrap}>
            <Text style={styles.osNumberText}>{item.os_label || 'OS'}</Text>
          </View>
          <View style={[styles.statusBadge, { backgroundColor: badgeBg }]}>
            <Text style={[styles.statusBadgeText, { color: badgeTextColor }]}>
              {item.status_label || 'Aberta'}
            </Text>
          </View>
        </View>

        {/* Descrição */}
        <Text style={styles.historyDescription}>
          {item.description || 'Sem descrição'}
        </Text>

        {/* Linha Inferior: Data e Oficina */}
        <View style={styles.historyFooter}>
          <View style={styles.historyFooterItem}>
            <Clock size={13} color="#9CA3AF" />
            <Text style={styles.historyFooterText}>
              {item.formatted_date || '--/--/----'}
            </Text>
          </View>

          {Boolean(item.technician) && (
            <View style={styles.historyFooterItem}>
              <Wrench size={13} color="#9CA3AF" />
              <Text style={styles.historyFooterText} numberOfLines={1}>
                {item.technician}
              </Text>
            </View>
          )}
        </View>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      {/* ─── Header Escuro ─── */}
      <View
        style={[styles.header, { paddingTop: Math.max(insets.top, 16) + 10 }]}
      >
        <Text style={styles.headerTitle} maxFontSizeMultiplier={FONT_SCALE.normal}>
          Manutenção
        </Text>
        <Text style={styles.headerSubtitle} maxFontSizeMultiplier={FONT_SCALE.normal}>
          Acompanhe o cuidado do seu veículo
        </Text>

        {/* Seletor do Veículo: "PLACA · km atual" (odometer_km real) */}
        {selectedVehicle && (
          <TouchableOpacity
            style={styles.vehicleSelector}
            activeOpacity={0.75}
            onPress={() => setSelectorOpen(!selectorOpen)}
          >
            <View style={styles.vehicleSelectorLeft}>
              <VehicleTypeIcon
                type={getIcon(selectedVehicle.id)}
                size={18}
                color={COLORS.black}
              />
              <Text
                style={styles.vehicleSelectorText}
                numberOfLines={1}
                maxFontSizeMultiplier={FONT_SCALE.compact}
              >
                {selectedVehicle.plate} ·{' '}
                {selectedVehicle.odometer_km > 0
                  ? `${selectedVehicle.odometer_km.toLocaleString('pt-BR')} km`
                  : '0 km'}
              </Text>
            </View>
            {selectorOpen ? (
              <ChevronUp size={18} color="#374151" />
            ) : (
              <ChevronDown size={18} color="#374151" />
            )}
          </TouchableOpacity>
        )}

        {/* Dropdown de veículos */}
        {selectorOpen && (
          <View style={styles.vehicleDropdown}>
            {vehicles.map((v) => (
              <TouchableOpacity
                key={String(v.id)}
                style={[
                  styles.vehicleDropdownItem,
                  String(v.id) === String(selectedVehicle?.id) &&
                    styles.vehicleDropdownItemActive,
                ]}
                onPress={() => handleSelectVehicle(v)}
                activeOpacity={0.75}
              >
                <Text
                  style={[
                    styles.vehicleDropdownText,
                    String(v.id) === String(selectedVehicle?.id) &&
                      styles.vehicleDropdownTextActive,
                  ]}
                >
                  {v.plate} ·{' '}
                  {(v.odometer_km ?? 0) > 0
                    ? `${(v.odometer_km).toLocaleString('pt-BR')} km`
                    : '0 km'}
                </Text>
                {String(v.id) === String(selectedVehicle?.id) && (
                  <Check size={14} color={COLORS.black} strokeWidth={2.5} />
                )}
              </TouchableOpacity>
            ))}
          </View>
        )}

        {/* Alternador de Abas: Planos Preventivos vs Histórico */}
        <View style={styles.tabToggle}>
          <TouchableOpacity
            style={[styles.tabButton, activeTab === 'plans' && styles.tabButtonActive]}
            onPress={() => setActiveTab('plans')}
            activeOpacity={0.8}
          >
            <Text
              style={[
                styles.tabButtonText,
                activeTab === 'plans' && styles.tabButtonTextActive,
              ]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.85}
              maxFontSizeMultiplier={FONT_SCALE.compact}
            >
              Planos {maintenanceItems.length > 0 ? `(${maintenanceItems.length})` : ''}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.tabButton, activeTab === 'records' && styles.tabButtonActive]}
            onPress={() => setActiveTab('records')}
            activeOpacity={0.8}
          >
            <Text
              style={[
                styles.tabButtonText,
                activeTab === 'records' && styles.tabButtonTextActive,
              ]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.85}
              maxFontSizeMultiplier={FONT_SCALE.compact}
            >
              Histórico {maintenanceRecords.length > 0 ? `(${maintenanceRecords.length})` : ''}
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* ─── Conteúdo ─── */}
      {loading ? (
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color={COLORS.primary} />
          <Text style={styles.loadingText}>Carregando manutenções...</Text>
        </View>
      ) : error ? (
        <View style={styles.centerContainer}>
          <AlertCircle size={44} color="#EF4444" />
          <Text style={styles.errorTitle}>Não foi possível carregar</Text>
          <Text style={styles.errorDescription}>{error}</Text>
          <TouchableOpacity
            style={styles.retryButton}
            onPress={fetchData}
            activeOpacity={0.8}
          >
            <Text style={styles.retryButtonText}>Tentar novamente</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={activeTab === 'plans' ? maintenanceItems : (maintenanceRecords as any)}
          keyExtractor={(item) => String(item.id)}
          renderItem={
            activeTab === 'plans'
              ? (renderMaintenanceCard as any)
              : (renderHistoryCard as any)
          }
          contentContainerStyle={[
            styles.listContent,
            { paddingBottom: SIZES.screenPaddingBottom + 76 },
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
            activeTab === 'plans' ? (
              <View style={styles.emptyContainer}>
                <Wrench size={52} color="#D1D5DB" />
                <Text style={styles.emptyTitle}>Sem planos preventivos</Text>
                <Text style={styles.emptySubtitle}>
                  Toque no botão + abaixo para cadastrar um plano preventivo para este veículo.
                </Text>
              </View>
            ) : (
              <View style={styles.emptyContainer}>
                <Wrench size={52} color="#D1D5DB" />
                <Text style={styles.emptyTitle}>Nenhuma manutenção registrada</Text>
                <Text style={styles.emptySubtitle}>
                  O histórico de ordens de serviço deste veículo aparecerá aqui.
                </Text>
              </View>
            )
          }
        />
      )}

      {/* ─── FAB Vermelho Flutuante: POST /maintenance { action: "save_plan" } (Apenas na aba Planos) ─── */}
      {activeTab === 'plans' && (
        <TouchableOpacity
          style={[
            styles.fab,
            { bottom: 16 },
          ]}
          activeOpacity={0.85}
          onPress={() => setModalNewOpen(true)}
        >
          <Plus size={28} color={COLORS.onPrimary} strokeWidth={2.5} />
        </TouchableOpacity>
      )}

      {/* ─── Modal de Ação do Plano (Concluir / Excluir) ─── */}
      {selectedPlan !== null && (
      <Modal
        visible
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedPlan(null)}
      >
        <TouchableOpacity
          style={styles.modalBackdrop}
          activeOpacity={1}
          onPress={() => setSelectedPlan(null)}
        >
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>{selectedPlan?.title}</Text>
            <Text style={styles.modalSubtitle}>
              {selectedPlan?.status_label || 'Em dia'} · A cada{' '}
              {(selectedPlan?.interval_km ?? 10000).toLocaleString('pt-BR')} km
            </Text>

            <TouchableOpacity
              style={styles.completeBtn}
              onPress={() => selectedPlan && handleCompletePlan(selectedPlan)}
              activeOpacity={0.85}
            >
              <CheckCircle2 size={18} color="#FFFFFF" />
              <Text style={styles.completeBtnText}>Concluir manutenção</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.deleteBtn}
              onPress={() => selectedPlan && handleDeletePlan(selectedPlan)}
              activeOpacity={0.85}
            >
              <Trash2 size={18} color="#DC2626" />
              <Text style={styles.deleteBtnText}>Excluir plano</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.cancelBtn}
              onPress={() => setSelectedPlan(null)}
            >
              <Text style={styles.cancelBtnText}>Cancelar</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>
      )}

      {/* ─── Modal de Novo Plano ─── */}
      {modalNewOpen && (
      <Modal
        visible
        transparent
        animationType="slide"
        onRequestClose={() => setModalNewOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.newPlanCard}>
            <View style={styles.newPlanHeader}>
              <Text style={styles.newPlanTitle}>Novo Plano</Text>
              <TouchableOpacity onPress={() => setModalNewOpen(false)}>
                <X size={20} color="#6B7280" />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingBottom: 10 }}>
              <Text style={styles.inputLabel}>Nome da manutenção</Text>
              <TextInput
                style={styles.modalInput}
                placeholder="Ex: Troca de óleo, Pneus, Freios..."
                placeholderTextColor="#9CA3AF"
                value={newTitle}
                onChangeText={setNewTitle}
              />

              <Text style={styles.inputLabel}>Intervalo em km</Text>
              <TextInput
                style={styles.modalInput}
                placeholder="Ex: 10000"
                placeholderTextColor="#9CA3AF"
                keyboardType="numeric"
                value={newInterval}
                onChangeText={setNewInterval}
              />

              <Text style={styles.inputLabel}>Avisar com antecedência (km)</Text>
              <TextInput
                style={styles.modalInput}
                placeholder="Ex: 1000 (opcional)"
                placeholderTextColor="#9CA3AF"
                keyboardType="numeric"
                value={newWarnKm}
                onChangeText={setNewWarnKm}
              />

              <Text style={styles.inputLabel}>Km na última realização</Text>
              <TextInput
                style={styles.modalInput}
                placeholder="Ex: 45000 (opcional)"
                placeholderTextColor="#9CA3AF"
                keyboardType="numeric"
                value={newLastDoneKm}
                onChangeText={setNewLastDoneKm}
              />

              <Text style={styles.inputLabel}>Intervalo em meses</Text>
              <TextInput
                style={styles.modalInput}
                placeholder="Ex: 6 (opcional)"
                placeholderTextColor="#9CA3AF"
                keyboardType="numeric"
                value={newIntervalMonths}
                onChangeText={setNewIntervalMonths}
              />

              <Text style={styles.inputLabel}>Tipo de ícone</Text>
              <View style={styles.typeRow}>
                {(['oil', 'tires', 'brakes', 'general'] as const).map((t) => (
                  <TouchableOpacity
                    key={t}
                    style={[
                      styles.typeChip,
                      newType === t && styles.typeChipActive,
                    ]}
                    onPress={() => setNewType(t)}
                  >
                    <Text
                      style={[
                        styles.typeChipText,
                        newType === t && styles.typeChipTextActive,
                      ]}
                    >
                      {t === 'oil'
                        ? 'Óleo'
                        : t === 'tires'
                        ? 'Pneus'
                        : t === 'brakes'
                        ? 'Freios'
                        : 'Geral'}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <TouchableOpacity
                style={styles.savePlanBtn}
                onPress={handleSavePlan}
                disabled={submitting}
                activeOpacity={0.85}
              >
                {submitting ? (
                  <ActivityIndicator color={COLORS.black} size="small" />
                ) : (
                  <Text style={styles.savePlanBtnText}>Salvar Plano</Text>
                )}
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>
      )}

      <ConfirmDialog
        visible={confirmDialog.visible}
        type={confirmDialog.type}
        title={confirmDialog.title}
        description={confirmDialog.description}
        confirmText={confirmDialog.confirmText}
        singleButton={confirmDialog.singleButton}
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
    backgroundColor: COLORS.background,
  },
  header: {
    backgroundColor: COLORS.black,
    paddingHorizontal: 20,
    paddingBottom: 20,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    zIndex: 10,
  },
  headerTitle: {
    fontFamily: FONTS.bold,
    fontSize: 28,
    color: COLORS.textWhite,
    marginBottom: 4,
  },
  headerSubtitle: {
    fontFamily: FONTS.regular,
    fontSize: 13,
    color: '#9CA3AF',
    marginBottom: 16,
  },
  vehicleSelector: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.card,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  vehicleSelectorLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  vehicleSelectorText: {
    fontFamily: FONTS.semiBold,
    fontSize: 15,
    color: COLORS.black,
    flex: 1,
  },
  vehicleDropdown: {
    backgroundColor: COLORS.card,
    borderRadius: 14,
    marginTop: 8,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 10,
    elevation: 4,
  },
  vehicleDropdownItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 13,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  vehicleDropdownItemActive: {
    backgroundColor: COLORS.primaryTint,
  },
  vehicleDropdownText: {
    fontFamily: FONTS.medium,
    fontSize: 14,
    color: COLORS.textSecondary,
  },
  vehicleDropdownTextActive: {
    color: COLORS.primaryDark,
    fontFamily: FONTS.semiBold,
  },
  tabToggle: {
    flexDirection: 'row',
    backgroundColor: '#1C1C1E',
    borderRadius: 12,
    padding: 3,
    marginTop: 14,
    gap: 4,
  },
  tabButton: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabButtonActive: {
    backgroundColor: COLORS.primary,
  },
  tabButtonText: {
    fontFamily: FONTS.semiBold,
    fontSize: 13,
    color: '#9CA3AF',
  },
  tabButtonTextActive: {
    color: COLORS.onPrimary,
    fontFamily: FONTS.bold,
  },
  listContent: {
    padding: 16,
    gap: 14,
  },
  maintenanceCard: {
    backgroundColor: COLORS.card,
    borderRadius: SIZES.cardRadius,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  maintenanceCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  maintenanceLeftRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  maintenanceIconBox: {
    width: 48,
    height: 48,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  maintenanceTitleCol: {
    flex: 1,
  },
  maintenanceTitle: {
    fontFamily: FONTS.semiBold,
    fontSize: 15,
    color: COLORS.black,
  },
  maintenanceSubtitle: {
    fontFamily: FONTS.regular,
    fontSize: 12,
    color: '#9CA3AF',
    marginTop: 2,
  },
  progressBarBg: {
    height: 7,
    backgroundColor: '#F3F4F6',
    borderRadius: 4,
    overflow: 'hidden',
    marginBottom: 8,
  },
  progressBarFill: {
    height: '100%',
    borderRadius: 4,
  },
  progressLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  statusLabel: {
    fontFamily: FONTS.semiBold,
    fontSize: 12,
  },
  intervalLabel: {
    fontFamily: FONTS.medium,
    fontSize: 11,
    color: '#9CA3AF',
  },
  historyCard: {
    backgroundColor: COLORS.card,
    borderRadius: SIZES.cardRadius,
    padding: 16,
    gap: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  historyCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  osBadgeWrap: {
    backgroundColor: '#F3F4F6',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  osNumberText: {
    fontFamily: FONTS.bold,
    fontSize: 13,
    color: '#1F2937',
    letterSpacing: 0.5,
  },
  statusBadge: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 8,
  },
  statusBadgeText: {
    fontFamily: FONTS.bold,
    fontSize: 11,
  },
  historyDescription: {
    fontFamily: FONTS.semiBold,
    fontSize: 14.5,
    color: COLORS.black,
    lineHeight: 20,
  },
  historyFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 14,
    marginTop: 2,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6',
  },
  historyFooterItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  historyFooterText: {
    fontFamily: FONTS.regular,
    fontSize: 12,
    color: '#6B7280',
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
    paddingVertical: 60,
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
  },
  retryButton: {
    backgroundColor: COLORS.primary,
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 12,
  },
  retryButtonText: {
    fontFamily: FONTS.bold,
    fontSize: 14,
    color: COLORS.onPrimary,
  },
  fab: {
    position: 'absolute',
    right: 20,
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: COLORS.primary,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.45,
    shadowRadius: 12,
    elevation: 8,
    zIndex: 999,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  modalCard: {
    width: '100%',
    maxWidth: 320,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 20,
    gap: 12,
  },
  modalTitle: {
    fontFamily: FONTS.bold,
    fontSize: 18,
    color: COLORS.black,
    textAlign: 'center',
  },
  modalSubtitle: {
    fontFamily: FONTS.regular,
    fontSize: 13,
    color: '#6B7280',
    textAlign: 'center',
    marginBottom: 6,
  },
  completeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#10B981',
    borderRadius: 14,
    paddingVertical: 13,
  },
  completeBtnText: {
    fontFamily: FONTS.bold,
    fontSize: 14,
    color: '#FFFFFF',
  },
  deleteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#FEE2E2',
    borderRadius: 14,
    paddingVertical: 13,
  },
  deleteBtnText: {
    fontFamily: FONTS.bold,
    fontSize: 14,
    color: '#DC2626',
  },
  cancelBtn: {
    paddingVertical: 10,
    alignItems: 'center',
  },
  cancelBtnText: {
    fontFamily: FONTS.semiBold,
    fontSize: 14,
    color: '#6B7280',
  },
  newPlanCard: {
    width: '100%',
    maxWidth: 340,
    maxHeight: '85%',
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 22,
    gap: 10,
  },
  newPlanHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  newPlanTitle: {
    fontFamily: FONTS.bold,
    fontSize: 18,
    color: COLORS.black,
  },
  inputLabel: {
    fontFamily: FONTS.semiBold,
    fontSize: 12.5,
    color: '#374151',
    marginTop: 4,
  },
  modalInput: {
    height: 48,
    backgroundColor: '#F9FAFB',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    paddingHorizontal: 14,
    fontFamily: FONTS.regular,
    fontSize: 14,
    color: COLORS.black,
  },
  typeRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 8,
  },
  typeChip: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#F3F4F6',
    alignItems: 'center',
  },
  typeChipActive: {
    backgroundColor: COLORS.primary,
  },
  typeChipText: {
    fontFamily: FONTS.medium,
    fontSize: 12,
    color: '#4B5563',
  },
  typeChipTextActive: {
    fontFamily: FONTS.bold,
    color: COLORS.onPrimary,
  },
  savePlanBtn: {
    backgroundColor: COLORS.primary,
    borderRadius: 14,
    height: 50,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 8,
  },
  savePlanBtnText: {
    fontFamily: FONTS.bold,
    fontSize: 15,
    color: COLORS.onPrimary,
  },
});
