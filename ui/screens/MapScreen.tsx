import React, { useMemo } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useAuth } from '../../contexts/AuthContext';
import { LIST_BOTTOM_PADDING, Palette } from '../theme/theme';
import { useTheme } from '../theme/ThemeContext';
import { Vehicle } from '../types';
import { Card, ErrorBanner, ScreenHeader, VehicleRow } from '../components/ui';
import { LiveMapbox } from '../components/LiveMapbox';

/**
 * Mapa da frota. Sem ScrollView sobre o mapa: o mapa tem altura própria e a
 * lista rola abaixo dele, evitando briga de gesto no iOS.
 */
export function MapScreen({
  vehicles,
  refreshing,
  error,
  onRefresh,
  focusVehicleId,
  openVehicle,
}: {
  vehicles: Vehicle[];
  refreshing: boolean;
  error: string | null;
  onRefresh: () => void;
  focusVehicleId?: string | null;
  openVehicle: (v: Vehicle) => void;
}) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { mapProvider } = useAuth();
  const moving = vehicles.filter((v) => !v.offline && v.status === 'andando').length;

  return (
    <View style={{ flex: 1 }}>
      <ScreenHeader
        title="Mapa"
        subtitle={`${vehicles.length} ${vehicles.length === 1 ? 'veículo' : 'veículos'} · ${moving} andando agora`}
      />
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={colors.primary}
            colors={[colors.primary]}
          />
        }
      >
        {error ? <ErrorBanner message={error} onRetry={onRefresh} /> : null}
        <LiveMapbox
          vehicles={vehicles}
          height={380}
          mapProvider={mapProvider}
          focusVehicleId={focusVehicleId}
          onSelect={openVehicle}
        />
        <Text style={styles.hint}>
          Toque em um veículo no mapa ou na lista para abrir o detalhe.
        </Text>
        <View style={{ gap: 12 }}>
          {vehicles.map((v) => (
            <VehicleRow key={v.id} vehicle={v} onPress={() => openVehicle(v)} />
          ))}
          {vehicles.length === 0 ? (
            <Card>
              <Text style={styles.hint}>Nenhum veículo disponível no momento.</Text>
            </Card>
          ) : null}
        </View>
      </ScrollView>
    </View>
  );
}

function createStyles(colors: Palette) {
  return StyleSheet.create({
    content: { padding: 16, paddingTop: 6, paddingBottom: LIST_BOTTOM_PADDING, gap: 14 },
    hint: { color: colors.muted, fontSize: 13.5, lineHeight: 19 },
  });
}
