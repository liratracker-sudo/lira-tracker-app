
import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useMemo } from 'react';
import { LIST_BOTTOM_PADDING, Palette } from '../theme/theme';
import { useTheme } from '../theme/ThemeContext';
import { vehicles } from '../data/mock';
import { ScreenName, Vehicle } from '../data/types';
import { ScreenHeader, VehicleRow } from '../components/ui';
import { MapMock } from '../components/MapMock';

/** Mapa da frota. Sem ScrollView sobre o mapa: o mapa tem altura própria e a
 *  lista rola abaixo dele, então gesto de mapa e gesto de rolagem não brigam. */
export function MapScreen({ navigate, openVehicle }: {
  navigate: (s: ScreenName) => void; openVehicle: (v: Vehicle) => void;
}) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const moving = vehicles.filter((v) => v.status === 'andando').length;
  return (
    <View style={{ flex: 1 }}>
      <ScreenHeader title="Mapa" subtitle={`${vehicles.length} veículos • ${moving} andando agora`} />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <MapMock vehicles={vehicles} height={380} onSelect={openVehicle} />
        <Text style={styles.hint}>Toque em um veículo no mapa ou na lista para abrir o detalhe.</Text>
        <View style={{ gap: 12 }}>
          {vehicles.map((v) => <VehicleRow key={v.id} vehicle={v} onPress={() => openVehicle(v)} />)}
        </View>
      </ScrollView>
    </View>
  );
}
function createStyles(colors: Palette) {
  return StyleSheet.create({
  content: { padding: 16, paddingTop: 6, paddingBottom: LIST_BOTTOM_PADDING, gap: 14 },
  hint: { color: colors.muted, fontSize: 13.5 },
  });
}
