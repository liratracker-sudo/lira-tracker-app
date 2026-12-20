
import React, { useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useMemo } from 'react';
import { Palette } from '../theme/theme';
import { useTheme } from '../theme/ThemeContext';
import { LIST_BOTTOM_PADDING, MIN_TOUCH } from '../theme/theme';
import { account } from '../data/mock';
import { ScreenName, Vehicle } from '../data/types';
import { Card, GhostButton, PrimaryButton, ScreenHeader, StatusPill } from '../components/ui';
import { MapMock } from '../components/MapMock';

export function VehicleDetailScreen({ vehicle, navigate }: { vehicle: Vehicle; navigate: (s: ScreenName) => void }) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [confirmBlock, setConfirmBlock] = useState(false);
  const action = (label: string) => Alert.alert(label, 'Ação de demonstração. Em produção, chama a API real.');

  return (
    <View style={{ flex: 1 }}>
      <ScreenHeader title={vehicle.model} subtitle={`${vehicle.plate} • ${vehicle.type}`}
        onBack={() => navigate('veiculos')} />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <MapMock vehicles={[vehicle]} height={300} route />
        <Card>
          <View style={styles.rowBetween}>
            <Text style={styles.model}>{vehicle.model}</Text>
            <StatusPill status={vehicle.status} />
          </View>
          <Text style={styles.muted}>{vehicle.address || 'endereço não disponível'} • atualizado {vehicle.updatedAgo}</Text>
          <View style={styles.stats}>
            <View style={styles.statBox}><Text style={styles.speed}>{vehicle.speedKmh}<Text style={styles.unit}> km/h</Text></Text><Text style={styles.muted}>Velocidade atual</Text></View>
            <View style={styles.statBox}><Text style={styles.statValue}>{vehicle.ignition ? 'Ligada' : 'Desligada'}</Text><Text style={styles.muted}>Ignição</Text></View>
            <View style={styles.statBox}><Text style={styles.statValue}>{vehicle.batteryPercent}%</Text><Text style={styles.muted}>Bateria</Text></View>
            <View style={styles.statBox}><Text style={styles.statValue}>{vehicle.signal}</Text><Text style={styles.muted}>Sinal GPS</Text></View>
          </View>
          <Text style={styles.muted}>Distância hoje: {vehicle.kmToday.toFixed(1).replace('.', ',')} km</Text>
        </Card>

        <View style={styles.actions}>
          {account.canBlock ? (
            <View style={styles.actionHalf}>
              <PrimaryButton label="Bloquear" icon="lock-closed" onPress={() => setConfirmBlock(true)} />
            </View>
          ) : null}
          <View style={styles.actionHalf}><GhostButton label="Âncora" icon="boat" onPress={() => action('Âncora')} /></View>
          <View style={styles.actionHalf}><GhostButton label="Compartilhar" icon="share-social" onPress={() => action('Compartilhar')} /></View>
          <View style={styles.actionHalf}><GhostButton label="Histórico" icon="time" onPress={() => action('Histórico')} /></View>
          <View style={styles.actionHalf}><GhostButton label="Manutenção" icon="construct" onPress={() => navigate('manutencao')} /></View>
        </View>
      </ScrollView>

      {/* Modal de confirmação: fundo e cartão são irmãos; o fundo fecha ao tocar,
          o cartão fica acima (zIndex) e seus botões recebem o toque normalmente. */}
      <Modal visible={confirmBlock} transparent animationType="fade" onRequestClose={() => setConfirmBlock(false)}>
        <View style={styles.modalRoot}>
          <Pressable accessibilityLabel="Cancelar bloqueio" style={styles.backdrop} onPress={() => setConfirmBlock(false)} />
          <View style={styles.modalCard}>
            <Ionicons name="warning" size={34} color={colors.primary} />
            <Text style={styles.modalTitle}>Bloquear veículo?</Text>
            <Text style={styles.modalText}>
              Você está prestes a bloquear {vehicle.model} ({vehicle.plate}). Só bloqueie com o veículo parado e em segurança.
            </Text>
            <PrimaryButton label={`Bloquear ${vehicle.plate}`} icon="lock-closed" onPress={() => {
              setConfirmBlock(false);
              Alert.alert('Demonstração', 'Nenhum comando foi enviado. Em produção, a API valida permissão e veículo parado no servidor.');
            }} />
            <GhostButton label="Cancelar" onPress={() => setConfirmBlock(false)} />
          </View>
        </View>
      </Modal>
    </View>
  );
}

function createStyles(colors: Palette) {
  return StyleSheet.create({
  content: { padding: 16, paddingTop: 6, paddingBottom: LIST_BOTTOM_PADDING, gap: 16 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' },
  model: { fontSize: 20, fontWeight: '900', color: colors.text, flexShrink: 1 },
  muted: { color: colors.muted, fontSize: 13.5, lineHeight: 19 },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginVertical: 12 },
  statBox: { flexGrow: 1, flexBasis: '42%', backgroundColor: colors.roseBg, borderRadius: 16, padding: 12, minHeight: 76, justifyContent: 'center' },
  speed: { fontSize: 34, fontWeight: '900', color: colors.text },
  unit: { fontSize: 15, color: colors.muted },
  statValue: { fontSize: 18, fontWeight: '900', color: colors.text },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  actionHalf: { flexGrow: 1, flexBasis: '46%' },
  modalRoot: { flex: 1, justifyContent: 'center', padding: 22 },
  backdrop: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: colors.backdrop },
  modalCard: { backgroundColor: colors.card, borderRadius: 24, padding: 22, gap: 14, zIndex: 2, elevation: 6 },
  modalTitle: { fontSize: 21, fontWeight: '900', color: colors.text },
  modalText: { fontSize: 15, lineHeight: 22, color: colors.muted },
  });
}
