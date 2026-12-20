import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  BackHandler,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Audio } from 'expo-av';
import * as Speech from 'expo-speech';
import Mapbox from '@rnmapbox/maps';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  Lock,
  MapPin,
  Power,
  RefreshCw,
  ShieldCheck,
  Unlock,
  Volume2,
  XCircle,
} from 'lucide-react-native';
import { COLORS, FONTS, FONT_SCALE } from '../constants/theme';
import { useAuth } from '../contexts/AuthContext';
import {
  api,
  PendingTrackerTest,
  TrackerTestStateResponse,
  TrackerTestStepId,
} from '../services/api';
import {
  isTrackerTestPostponed,
  markTrackerTestPostponed,
} from '../services/trackerTestSession';
import { MapErrorBoundary } from '../components/MapErrorBoundary';

const STEPS: TrackerTestStepId[] = [
  'ignition_on',
  'location',
  'block',
  'unblock',
  'ignition_off',
];

const STEP_LABELS: Record<TrackerTestStepId, string> = {
  ignition_on: 'Ligar ignição',
  location: 'Localização',
  block: 'Bloqueio',
  unblock: 'Desbloqueio',
  ignition_off: 'Desligar ignição',
};

function formatElapsed(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export default function TrackerTestScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const params = useLocalSearchParams<{
    vehicleId?: string;
    manual?: string;
    resumeUnblock?: string;
  }>();
  const { token } = useAuth();

  const isManual = params.manual === '1';
  const resumeUnblock = params.resumeUnblock === '1';

  const [queue, setQueue] = useState<PendingTrackerTest[]>([]);
  const [activeVehicleId, setActiveVehicleId] = useState<string | null>(
    params.vehicleId ? String(params.vehicleId) : null
  );
  const [state, setState] = useState<TrackerTestStateResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [acting, setActing] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [forcePostKeyPrompt, setForcePostKeyPrompt] = useState(false);

  const lastSpokenKeyRef = useRef<string | null>(null);
  const resumeAbandonedSentRef = useRef(false);
  const soundRef = useRef<Audio.Sound | null>(null);
  const speakSeqRef = useRef(0);
  const audioConfiguredRef = useRef(false);
  const mountedRef = useRef(true);
  const activeVehicleIdRef = useRef(activeVehicleId);
  activeVehicleIdRef.current = activeVehicleId;
  const actingRef = useRef<string | null>(null);
  actingRef.current = acting;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const stopCurrentAudio = useCallback(async () => {
    try {
      Speech.stop();
    } catch {}
    const current = soundRef.current;
    soundRef.current = null;
    if (current) {
      try {
        await current.stopAsync();
      } catch {}
      try {
        await current.unloadAsync();
      } catch {}
    }
  }, []);

  const speakFull = useCallback(
    (text: string) => {
      if (!text) return;
      const seq = ++speakSeqRef.current;

      void (async () => {
        await stopCurrentAudio();
        if (seq !== speakSeqRef.current) return;

        if (token) {
          try {
            if (!audioConfiguredRef.current) {
              await Audio.setAudioModeAsync({
                playsInSilentModeIOS: true,
                staysActiveInBackground: false,
                shouldDuckAndroid: true,
              });
              audioConfiguredRef.current = true;
            }
            const req = api.getTtsAudioRequest(token, text, 'aoede');
            // Pre-warm server TTS cache with a 15s fetch so Android ExoPlayer's 8s read timeout never triggers on cold Gemini synthesis.
            const ctrl = new AbortController();
            const warmTimer = setTimeout(() => ctrl.abort(), 15000);
            try {
              const warmRes = await fetch(req.uri, {
                method: 'GET',
                headers: req.headers,
                signal: ctrl.signal,
              });
              if (!warmRes.ok) throw new Error(`TTS HTTP ${warmRes.status}`);
            } finally {
              clearTimeout(warmTimer);
            }
            if (seq !== speakSeqRef.current) return;
            const { sound } = await Audio.Sound.createAsync(
              { uri: req.uri, headers: req.headers },
              { shouldPlay: true }
            );
            if (seq !== speakSeqRef.current) {
              try {
                await sound.unloadAsync();
              } catch {}
              return;
            }
            soundRef.current = sound;
            sound.setOnPlaybackStatusUpdate((st) => {
              if (st.isLoaded && st.didJustFinish) {
                if (soundRef.current === sound) {
                  soundRef.current = null;
                }
                void sound.unloadAsync().catch(() => {});
              }
            });
            return;
          } catch {
            // Fall back to device speech if offline or server TTS fails
          }
        }

        if (seq !== speakSeqRef.current) return;
        try {
          Speech.speak(text, {
            language: 'pt-BR',
            rate: 0.96,
            pitch: 1.0,
          });
        } catch {
          // ignore speech errors
        }
      })();
    },
    [token, stopCurrentAudio]
  );

  useEffect(() => {
    return () => {
      speakSeqRef.current++;
      void stopCurrentAudio();
    };
  }, [stopCurrentAudio]);

  // Load queue from /api/mobile/profile if no explicit vehicleId was passed
  useEffect(() => {
    let mounted = true;
    if (!token) return;
    if (params.vehicleId) {
      setActiveVehicleId(String(params.vehicleId));
      return;
    }

    api
      .getProfile(token)
      .then((profile) => {
        if (!mounted) return;
        if (profile.pending_unblock) {
          setActiveVehicleId(profile.pending_unblock.vehicle_id);
          return;
        }
        const pending = (profile.tracker_tests_pending ?? []).filter(
          (v) => !isTrackerTestPostponed(v.vehicle_id)
        );
        setQueue(pending);
        if (pending.length > 0) {
          setActiveVehicleId(pending[0]!.vehicle_id);
        } else {
          router.replace('/(tabs)/vehicles');
        }
      })
      .catch(() => {
        if (mounted) router.replace('/(tabs)/vehicles');
      });

    return () => {
      mounted = false;
    };
  }, [token, params.vehicleId, router]);

  const fetchState = useCallback(
    async (silent = false) => {
      if (!token || !activeVehicleId) return;
      if (silent && actingRef.current) return;
      const targetId = activeVehicleId;
      try {
        if (!silent) setLoading(true);
        const res = await api.getTrackerTest(token, targetId);
        if (!mountedRef.current || activeVehicleIdRef.current !== targetId) return;

        // If reopened from cold start while a running test had blocked_by_test=true,
        // mark that interrupted attempt as abandoned so the mandatory Desbloqueio pendente screen shows first.
        if (
          resumeUnblock &&
          !resumeAbandonedSentRef.current &&
          res.status === 'running' &&
          res.blocked_by_test
        ) {
          resumeAbandonedSentRef.current = true;
          const abandoned = await api.postTrackerTest(token, {
            action: 'abandon',
            vehicle_id: targetId,
          });
          if (!mountedRef.current || activeVehicleIdRef.current !== targetId) return;
          setState(abandoned);
          return;
        }

        setState(res);
      } catch (e: any) {
        if (!mountedRef.current || activeVehicleIdRef.current !== targetId) return;
        if (!silent) {
          setErrorBanner(e?.message || 'Não foi possível carregar o teste do rastreador.');
        }
      } finally {
        if (mountedRef.current && !silent) setLoading(false);
      }
    },
    [token, activeVehicleId, resumeUnblock]
  );

  // Initial load + 3-second polling while active
  useEffect(() => {
    if (!activeVehicleId || !token) return;
    lastSpokenKeyRef.current = null;
    fetchState(false);

    const timer = setInterval(() => {
      fetchState(true);
    }, 3000);

    return () => clearInterval(timer);
  }, [activeVehicleId, token, fetchState]);

  const blockedByTest = Boolean(state?.blocked_by_test || state?.pending_unblock);

  // Block Android hardware back button whenever the vehicle is blocked by the test
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (blockedByTest) {
        const msg =
          'O veículo está bloqueado pelo teste. Conclua o desbloqueio antes de sair.';
        setErrorBanner(msg);
        speakFull(msg);
        return true;
      }
      if (!isManual) {
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [blockedByTest, isManual, speakFull]);

  // Compute effective narration (including forced restart prompt)
  const effectiveNarration = useMemo(() => {
    if (!state) return null;
    if (forcePostKeyPrompt) {
      const plate = state.vehicle.plate || '';
      return {
        key: `force_post_key:${plate}`,
        text: `Novo teste do rastreador do veículo placa ${plate}. Pergunta inicial: O equipamento está instalado em pós-chave? Escolha uma opção: Sim, Não, ou Fazer depois.`,
      };
    }
    return state.narration;
  }, [state, forcePostKeyPrompt]);

  // MANDATORY NARRATION: automatically speak every prompt + all response options
  useEffect(() => {
    if (!effectiveNarration?.key || !effectiveNarration?.text) return;
    if (lastSpokenKeyRef.current !== effectiveNarration.key) {
      lastSpokenKeyRef.current = effectiveNarration.key;
      speakFull(effectiveNarration.text);
    }
  }, [effectiveNarration?.key, effectiveNarration?.text, speakFull]);

  const exitOrNextInQueue = useCallback(async () => {
    speakSeqRef.current++;
    void stopCurrentAudio();

    if (isManual) {
      if (router.canGoBack()) router.back();
      else router.replace('/(tabs)/vehicles');
      return;
    }

    if (token) {
      try {
        const profile = await api.getProfile(token);
        if (!mountedRef.current) return;
        if (profile.pending_unblock) {
          setForcePostKeyPrompt(false);
          setActiveVehicleId(profile.pending_unblock.vehicle_id);
          return;
        }
        const remaining = (profile.tracker_tests_pending ?? []).filter(
          (v) => !isTrackerTestPostponed(v.vehicle_id)
        );
        setQueue(remaining);
        if (remaining.length > 0) {
          setForcePostKeyPrompt(false);
          setActiveVehicleId(remaining[0]!.vehicle_id);
          return;
        }
      } catch {
        // fall through to vehicles
      }
    }
    router.replace('/(tabs)/vehicles');
  }, [isManual, router, token, stopCurrentAudio]);

  const sendAction = useCallback(
    async (
      payload:
        | { action: 'start'; post_key: boolean }
        | { action: 'confirm_location'; ok: boolean }
        | { action: 'send_block' }
        | { action: 'send_unblock' }
        | { action: 'confirm_command'; ok: boolean }
        | { action: 'retry' }
        | { action: 'fail_step' }
        | { action: 'postpone' },
      tag: string
    ) => {
      if (!token || !activeVehicleId) return;

      // "Fazer depois": resposta imediata sem travar na fila de rede ou áudio
      if (payload.action === 'postpone') {
        setActing('postpone');
        speakSeqRef.current++;
        void stopCurrentAudio();
        markTrackerTestPostponed(activeVehicleId);
        void api
          .postTrackerTest(token, {
            action: 'postpone',
            vehicle_id: activeVehicleId,
          })
          .catch(() => {});

        if (isManual) {
          if (router.canGoBack()) router.back();
          else router.replace('/(tabs)/vehicles');
          return;
        }

        const remaining = queue.filter(
          (v) =>
            String(v.vehicle_id) !== String(activeVehicleId) &&
            !isTrackerTestPostponed(v.vehicle_id)
        );
        setQueue(remaining);
        if (remaining.length > 0) {
          setForcePostKeyPrompt(false);
          setActing(null);
          setActiveVehicleId(remaining[0]!.vehicle_id);
          return;
        }

        router.replace('/(tabs)/vehicles');
        return;
      }

      setActing(tag);
      setErrorBanner(null);
      try {
        const res = await api.postTrackerTest(token, {
          ...payload,
          vehicle_id: activeVehicleId,
        } as any);
        if (!mountedRef.current) return;
        setForcePostKeyPrompt(false);
        setState(res);
      } catch (e: any) {
        if (!mountedRef.current) return;
        const msg = e?.message || 'Não foi possível executar esta ação.';
        setErrorBanner(msg);
        speakFull(msg);
      } finally {
        if (mountedRef.current) setActing(null);
      }
    },
    [token, activeVehicleId, isManual, queue, router, speakFull, stopCurrentAudio]
  );

  if (loading && !state) {
    return (
      <View style={styles.loadingRoot}>
        <ActivityIndicator size="large" color={COLORS.primary} />
        <Text style={styles.loadingText}>Preparando teste do rastreador...</Text>
      </View>
    );
  }

  const plate = state?.vehicle.plate || 'VEÍCULO';
  const modelLabel = [state?.vehicle.brand, state?.vehicle.model]
    .filter(Boolean)
    .join(' ');
  const status = state?.status ?? 'idle';
  const curStep = state?.current_step ?? null;
  const showPostKeyPrompt =
    forcePostKeyPrompt ||
    (!state?.pending_unblock &&
      !state?.power_cut_repeated_failed &&
      (status === 'idle' || status === 'abandoned' || Boolean(state?.restart_required)));

  return (
    <View style={[styles.root, { paddingTop: Math.max(insets.top, 16) }]}>
      {/* Top Bar */}
      <View style={styles.topBar}>
        {isManual && !blockedByTest ? (
          <TouchableOpacity
            style={styles.iconBtn}
            onPress={() => {
              Speech.stop();
              if (router.canGoBack()) router.back();
              else router.replace('/(tabs)/vehicles');
            }}
          >
            <ChevronLeft size={22} color="#FFFFFF" />
          </TouchableOpacity>
        ) : (
          <View style={styles.iconBtnPlaceholder} />
        )}

        <View style={styles.headerCenter}>
          <Text
            style={styles.headerTitle}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.85}
            maxFontSizeMultiplier={FONT_SCALE.normal}
          >
            Teste do Rastreador
          </Text>
          <Text
            style={styles.headerSub}
            numberOfLines={1}
            maxFontSizeMultiplier={FONT_SCALE.normal}
          >
            {plate}
            {modelLabel ? ` · ${modelLabel}` : ''}
          </Text>
        </View>

        <TouchableOpacity
          style={styles.speakBtn}
          activeOpacity={0.75}
          delayPressIn={0}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          onPress={() => {
            if (effectiveNarration?.text) speakFull(effectiveNarration.text);
          }}
        >
          <Volume2 size={18} color={COLORS.onPrimary} />
        </TouchableOpacity>
      </View>

      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom, 24) + 24 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* Queue indicator */}
        {!isManual && queue.length > 1 && (
          <View style={styles.queueBadge}>
            <Text style={styles.queueBadgeText}>
              {queue.length} veículo(s) aguardando teste na conta
            </Text>
          </View>
        )}

        {/* Step Progress Bar (when running) */}
        {status === 'running' && !forcePostKeyPrompt && (
          <View style={styles.progressRow}>
            {STEPS.map((s, i) => {
              const st = state?.test?.steps?.[s]?.status ?? 'pending';
              const active = curStep === s;
              return (
                <View
                  key={s}
                  style={[
                    styles.progressChip,
                    st === 'passed' && styles.progressPassed,
                    st === 'failed' && styles.progressFailed,
                    active && styles.progressActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.progressNum,
                      (active || st === 'passed' || st === 'failed') && {
                        color: '#FFFFFF',
                      },
                    ]}
                    maxFontSizeMultiplier={FONT_SCALE.compact}
                  >
                    {i + 1}
                  </Text>
                  <Text
                    style={[
                      styles.progressLabel,
                      (active || st === 'passed' || st === 'failed') && {
                        color: '#FFFFFF',
                      },
                    ]}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.75}
                    maxFontSizeMultiplier={FONT_SCALE.compact}
                  >
                    {STEP_LABELS[s]}
                  </Text>
                </View>
              );
            })}
          </View>
        )}

        {/* Error banner */}
        {errorBanner && (
          <View style={styles.errorBox}>
            <AlertTriangle size={18} color="#FCA5A5" />
            <Text style={styles.errorBoxText}>{errorBanner}</Text>
          </View>
        )}

        {/* 1. MANDATORY PENDING UNBLOCK (highest priority) */}
        {state?.pending_unblock && status !== 'running' ? (
          <View style={[styles.card, styles.dangerCard]}>
            <View style={styles.cardIconDanger}>
              <Lock size={28} color="#DC2626" />
            </View>
            <Text style={styles.cardTitle}>Desbloqueio pendente</Text>
            <Text style={styles.cardBody}>
              O veículo <Text style={styles.bold}>{plate}</Text> ficou bloqueado durante o teste
              do rastreador. Precisamos desbloqueá-lo antes de continuar.
            </Text>

            {!state.unblock_awaiting_confirm ? (
              <TouchableOpacity
                style={[styles.primaryBtn, styles.successBtn]}
                disabled={!!acting}
                onPress={() => sendAction({ action: 'send_unblock' }, 'unblock')}
              >
                {acting === 'unblock' ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <>
                    <Unlock size={18} color="#FFFFFF" />
                    <Text style={styles.primaryBtnText}>Enviar desbloqueio agora</Text>
                  </>
                )}
              </TouchableOpacity>
            ) : (
              <View style={styles.btnStack}>
                <Text style={styles.questionText}>
                  O comando de desbloqueio foi enviado. O veículo foi desbloqueado?
                </Text>
                <TouchableOpacity
                  style={[styles.primaryBtn, styles.successBtn]}
                  disabled={!!acting}
                  onPress={() => sendAction({ action: 'confirm_command', ok: true }, 'confirm_unblock')}
                >
                  {acting === 'confirm_unblock' ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <Text style={styles.primaryBtnText}>Sim, desbloqueou</Text>
                  )}
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.secondaryBtn}
                  disabled={!!acting}
                  onPress={() => sendAction({ action: 'send_unblock' }, 'retry_unblock')}
                >
                  <RefreshCw size={16} color="#111827" />
                  <Text style={styles.secondaryBtnText}>Tentar de novo</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        ) : state?.power_cut_repeated_failed && !forcePostKeyPrompt ? (
          /* 2. FAILED BY REPEATED POWER CUTS */
          <View style={[styles.card, styles.dangerCard]}>
            <View style={styles.cardIconDanger}>
              <XCircle size={30} color="#DC2626" />
            </View>
            <Text style={styles.cardTitle}>Reprovado por alimentação</Text>
            <Text style={styles.cardBody}>
              O rastreador perdeu a alimentação após 3 reinícios seguidos. Oriente o instalador a
              revisar a ligação elétrica (pós-chave ou mau contato) antes de repetir.
            </Text>
            <View style={styles.btnStack}>
              <TouchableOpacity
                style={styles.primaryBtn}
                onPress={() => setForcePostKeyPrompt(true)}
              >
                <Text style={styles.primaryBtnText}>Testar novamente</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.secondaryBtn} onPress={exitOrNextInQueue}>
                <Text style={styles.secondaryBtnText}>Concluir</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : showPostKeyPrompt ? (
          /* 3. INITIAL QUESTION: POST-KEY (or restart after power cut) */
          <View style={styles.card}>
            {state?.restart_required && !forcePostKeyPrompt && (
              <View style={styles.warnBox}>
                <AlertTriangle size={18} color="#B45309" />
                <Text style={styles.warnBoxText}>
                  O rastreador perdeu a alimentação; a instalação parece estar em pós-chave ou com
                  mau contato. Vamos reiniciar o teste desde o começo.
                </Text>
              </View>
            )}

            <View style={styles.cardIconPrimary}>
              <ShieldCheck size={28} color={COLORS.primary} />
            </View>
            <Text style={styles.cardTitle} maxFontSizeMultiplier={FONT_SCALE.normal}>
              O equipamento está instalado em pós-chave?
            </Text>
            <Text style={styles.cardBody} maxFontSizeMultiplier={FONT_SCALE.normal}>
              • <Text style={styles.bold}>Sim:</Text> corte de energia ao desligar a chave é
              esperado e não interrompe o teste.{'\n'}• <Text style={styles.bold}>Não:</Text>{' '}
              qualquer corte de energia após iniciar interrompe e reinicia o teste.
            </Text>

            <View style={styles.btnStack}>
              <TouchableOpacity
                style={styles.primaryBtn}
                activeOpacity={0.75}
                delayPressIn={0}
                disabled={!!acting}
                onPress={() => sendAction({ action: 'start', post_key: true }, 'start_yes')}
              >
                {acting === 'start_yes' ? (
                  <ActivityIndicator color={COLORS.onPrimary} />
                ) : (
                  <Text style={styles.primaryBtnText} maxFontSizeMultiplier={FONT_SCALE.compact}>
                    Sim
                  </Text>
                )}
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.darkBtn}
                activeOpacity={0.75}
                delayPressIn={0}
                disabled={!!acting}
                onPress={() => sendAction({ action: 'start', post_key: false }, 'start_no')}
              >
                {acting === 'start_no' ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.darkBtnText} maxFontSizeMultiplier={FONT_SCALE.compact}>
                    Não
                  </Text>
                )}
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.ghostBtn}
                activeOpacity={0.7}
                delayPressIn={0}
                hitSlop={{ top: 10, bottom: 10, left: 12, right: 12 }}
                disabled={!!acting}
                onPress={() => sendAction({ action: 'postpone' }, 'postpone')}
              >
                {acting === 'postpone' ? (
                  <ActivityIndicator size="small" color="#374151" />
                ) : (
                  <Text style={styles.ghostBtnText} maxFontSizeMultiplier={FONT_SCALE.compact}>
                    Fazer depois
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        ) : status === 'passed' || status === 'failed' ? (
          /* 4. FINAL RESULT */
          <View style={styles.card}>
            <View
              style={
                status === 'passed' ? styles.cardIconSuccess : styles.cardIconWarn
              }
            >
              {status === 'passed' ? (
                <CheckCircle2 size={32} color="#059669" />
              ) : (
                <AlertTriangle size={32} color="#D97706" />
              )}
            </View>
            <Text style={styles.cardTitle}>
              {status === 'passed'
                ? 'Rastreador aprovado!'
                : 'Teste finalizado com falhas'}
            </Text>
            <Text style={styles.cardBody}>
              Resultado salvo no veículo <Text style={styles.bold}>{plate}</Text>.
            </Text>

            <View style={styles.summaryList}>
              {STEPS.map((s) => {
                const st = state?.test?.steps?.[s]?.status;
                const ok = st === 'passed';
                return (
                  <View key={s} style={styles.summaryRow}>
                    <Text style={styles.summaryLabel}>{STEP_LABELS[s]}</Text>
                    <View
                      style={[
                        styles.summaryBadge,
                        ok ? styles.summaryBadgeOk : styles.summaryBadgeFail,
                      ]}
                    >
                      <Text
                        style={[
                          styles.summaryBadgeText,
                          ok ? { color: '#065F46' } : { color: '#991B1B' },
                        ]}
                      >
                        {ok ? 'Aprovado' : 'Falhou'}
                      </Text>
                    </View>
                  </View>
                );
              })}
            </View>

            <View style={styles.btnStack}>
              <TouchableOpacity style={styles.primaryBtn} onPress={exitOrNextInQueue}>
                <Text style={styles.primaryBtnText}>Concluir</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.secondaryBtn}
                onPress={() => setForcePostKeyPrompt(true)}
              >
                <RefreshCw size={16} color="#111827" />
                <Text style={styles.secondaryBtnText}>Testar novamente</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : (
          /* 5. RUNNING STEPS 1..5 */
          <View style={styles.card}>
            {/* STEP 1: IGNITION ON */}
            {curStep === 'ignition_on' && (
              <>
                <View style={styles.cardIconPrimary}>
                  <Power size={28} color={COLORS.primary} />
                </View>
                <Text style={styles.stepTag}>ETAPA 1 DE 5</Text>
                <Text style={styles.cardTitle}>Ligue a ignição</Text>
                <Text style={styles.cardBody}>
                  Gire a chave do veículo <Text style={styles.bold}>{plate}</Text> e aguarde o
                  rastreador enviar uma leitura nova com a ignição ligada.
                </Text>

                {!state?.step_timed_out ? (
                  <View style={styles.waitingBox}>
                    <ActivityIndicator size="small" color={COLORS.primary} />
                    <Text style={styles.waitingText}>
                      Aguardando rastreador... ({formatElapsed(state?.step_elapsed_sec ?? 0)})
                    </Text>
                  </View>
                ) : (
                  <View style={styles.btnStack}>
                    <View style={styles.warnBox}>
                      <AlertTriangle size={18} color="#B45309" />
                      <Text style={styles.warnBoxText}>
                        Tempo esgotado sem leitura nova com a ignição ligada.
                      </Text>
                    </View>
                    <TouchableOpacity
                      style={styles.primaryBtn}
                      disabled={!!acting}
                      onPress={() => sendAction({ action: 'retry' }, 'retry')}
                    >
                      <RefreshCw size={16} color={COLORS.onPrimary} />
                      <Text style={styles.primaryBtnText}>Tentar de novo</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.secondaryBtn}
                      disabled={!!acting}
                      onPress={() => sendAction({ action: 'fail_step' }, 'fail_step')}
                    >
                      <Text style={styles.secondaryBtnText}>Marcar como falha e continuar</Text>
                    </TouchableOpacity>
                  </View>
                )}
              </>
            )}

            {/* STEP 2: LOCATION */}
            {curStep === 'location' && (
              <>
                <View style={styles.cardIconPrimary}>
                  <MapPin size={28} color={COLORS.primary} />
                </View>
                <Text style={styles.stepTag}>ETAPA 2 DE 5</Text>
                <Text style={styles.cardTitle}>Confira a localização</Text>

                {state?.location.ready &&
                state.location.latitude != null &&
                state.location.longitude != null ? (
                  <>
                    <View style={styles.mapFrame}>
                      <MapErrorBoundary onReset={() => fetchState(false)}>
                        <Mapbox.MapView
                          style={StyleSheet.absoluteFillObject}
                          styleURL={Mapbox.StyleURL.Street}
                          scrollEnabled={false}
                          zoomEnabled={false}
                          pitchEnabled={false}
                          rotateEnabled={false}
                          logoEnabled={false}
                          attributionEnabled={false}
                        >
                          <Mapbox.Camera
                            centerCoordinate={[
                              state.location.longitude,
                              state.location.latitude,
                            ]}
                            zoomLevel={15}
                            animationDuration={0}
                          />
                          <Mapbox.PointAnnotation
                            id="tracker-test-pin"
                            coordinate={[
                              state.location.longitude,
                              state.location.latitude,
                            ]}
                          >
                            <View style={styles.mapPin} />
                          </Mapbox.PointAnnotation>
                        </Mapbox.MapView>
                      </MapErrorBoundary>
                    </View>

                    <View style={styles.addressBox}>
                      <Text style={styles.addressLabel}>Endereço recebido:</Text>
                      <Text style={styles.addressText}>
                        {state.location.address || 'Posição exibida no mapa'}
                      </Text>
                    </View>

                    <Text style={styles.questionText}>A localização está correta?</Text>
                    <View style={styles.btnStack}>
                      <TouchableOpacity
                        style={[styles.primaryBtn, styles.successBtn]}
                        disabled={!!acting}
                        onPress={() => sendAction({ action: 'confirm_location', ok: true }, 'loc_ok')}
                      >
                        <Text style={styles.primaryBtnText}>Está correto</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.secondaryBtn}
                        disabled={!!acting}
                        onPress={() => sendAction({ action: 'confirm_location', ok: false }, 'loc_no')}
                      >
                        <Text style={styles.secondaryBtnText}>Não está correto</Text>
                      </TouchableOpacity>
                    </View>
                  </>
                ) : !state?.step_timed_out ? (
                  <View style={styles.waitingBox}>
                    <ActivityIndicator size="small" color={COLORS.primary} />
                    <Text style={styles.waitingText}>
                      Aguardando posição nova do rastreador... (
                      {formatElapsed(state?.step_elapsed_sec ?? 0)})
                    </Text>
                  </View>
                ) : (
                  <View style={styles.btnStack}>
                    <View style={styles.warnBox}>
                      <AlertTriangle size={18} color="#B45309" />
                      <Text style={styles.warnBoxText}>
                        Tempo esgotado sem posição nova após o início do teste.
                      </Text>
                    </View>
                    <TouchableOpacity
                      style={styles.primaryBtn}
                      disabled={!!acting}
                      onPress={() => sendAction({ action: 'retry' }, 'retry')}
                    >
                      <Text style={styles.primaryBtnText}>Tentar de novo</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.secondaryBtn}
                      disabled={!!acting}
                      onPress={() => sendAction({ action: 'fail_step' }, 'fail_step')}
                    >
                      <Text style={styles.secondaryBtnText}>Marcar como falha e continuar</Text>
                    </TouchableOpacity>
                  </View>
                )}
              </>
            )}

            {/* STEP 3: BLOCK */}
            {curStep === 'block' && (
              <>
                <View style={styles.cardIconDanger}>
                  <Lock size={28} color="#DC2626" />
                </View>
                <Text style={styles.stepTag}>ETAPA 3 DE 5</Text>
                <Text style={styles.cardTitle}>Teste de bloqueio</Text>
                <View style={styles.warnBox}>
                  <AlertTriangle size={18} color="#B45309" />
                  <Text style={styles.warnBoxText}>
                    O veículo precisa estar completamente parado em local seguro. O servidor recusa
                    bloqueio em movimento.
                  </Text>
                </View>

                {!state?.command_sent ? (
                  <View style={styles.btnStack}>
                    <TouchableOpacity
                      style={[styles.primaryBtn, styles.dangerBtn]}
                      disabled={!!acting}
                      onPress={() => sendAction({ action: 'send_block' }, 'send_block')}
                    >
                      {acting === 'send_block' ? (
                        <ActivityIndicator color="#FFFFFF" />
                      ) : (
                        <>
                          <Lock size={18} color="#FFFFFF" />
                          <Text style={styles.primaryBtnText}>Enviar bloqueio</Text>
                        </>
                      )}
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.secondaryBtn}
                      disabled={!!acting}
                      onPress={() => sendAction({ action: 'fail_step' }, 'fail_step')}
                    >
                      <Text style={styles.secondaryBtnText}>Marcar como falha e continuar</Text>
                    </TouchableOpacity>
                  </View>
                ) : state.awaiting_manual_command_confirm || state.step_timed_out ? (
                  <View style={styles.btnStack}>
                    <Text style={styles.questionText}>
                      O rastreador não devolveu retorno automático. O veículo bloqueou?
                    </Text>
                    <TouchableOpacity
                      style={styles.primaryBtn}
                      disabled={!!acting}
                      onPress={() => sendAction({ action: 'confirm_command', ok: true }, 'blk_ok')}
                    >
                      <Text style={styles.primaryBtnText}>Sim, bloqueou</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.secondaryBtn}
                      disabled={!!acting}
                      onPress={() => sendAction({ action: 'confirm_command', ok: false }, 'blk_no')}
                    >
                      <Text style={styles.secondaryBtnText}>Não bloqueou</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.ghostBtn}
                      disabled={!!acting}
                      onPress={() => sendAction({ action: 'retry' }, 'retry')}
                    >
                      <Text style={styles.ghostBtnText}>Tentar de novo</Text>
                    </TouchableOpacity>
                  </View>
                ) : (
                  <View style={styles.waitingBox}>
                    <ActivityIndicator size="small" color={COLORS.primary} />
                    <Text style={styles.waitingText}>
                      Aguardando confirmação do rastreador...
                    </Text>
                  </View>
                )}
              </>
            )}

            {/* STEP 4: UNBLOCK */}
            {curStep === 'unblock' && (
              <>
                <View style={styles.cardIconSuccess}>
                  <Unlock size={28} color="#059669" />
                </View>
                <Text style={styles.stepTag}>ETAPA 4 DE 5</Text>
                <Text style={styles.cardTitle}>Teste de desbloqueio</Text>
                <Text style={styles.cardBody}>
                  {blockedByTest
                    ? 'O veículo está bloqueado pelo teste. Envie o desbloqueio agora para liberá-lo.'
                    : 'Envie o comando de desbloqueio para confirmar o funcionamento.'}
                </Text>

                {!state?.command_sent ? (
                  <View style={styles.btnStack}>
                    <TouchableOpacity
                      style={[styles.primaryBtn, styles.successBtn]}
                      disabled={!!acting}
                      onPress={() => sendAction({ action: 'send_unblock' }, 'send_unblock')}
                    >
                      {acting === 'send_unblock' ? (
                        <ActivityIndicator color="#FFFFFF" />
                      ) : (
                        <>
                          <Unlock size={18} color="#FFFFFF" />
                          <Text style={styles.primaryBtnText}>Enviar desbloqueio</Text>
                        </>
                      )}
                    </TouchableOpacity>
                    {!blockedByTest && (
                      <TouchableOpacity
                        style={styles.secondaryBtn}
                        disabled={!!acting}
                        onPress={() => sendAction({ action: 'fail_step' }, 'fail_step')}
                      >
                        <Text style={styles.secondaryBtnText}>Marcar como falha e continuar</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                ) : state.awaiting_manual_command_confirm || state.step_timed_out ? (
                  <View style={styles.btnStack}>
                    <Text style={styles.questionText}>
                      O comando foi enviado. O veículo desbloqueou corretamente?
                    </Text>
                    <TouchableOpacity
                      style={[styles.primaryBtn, styles.successBtn]}
                      disabled={!!acting}
                      onPress={() => sendAction({ action: 'confirm_command', ok: true }, 'unblk_ok')}
                    >
                      <Text style={styles.primaryBtnText}>Sim, desbloqueou</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.secondaryBtn}
                      disabled={!!acting}
                      onPress={() => sendAction({ action: 'send_unblock' }, 'retry_unblock')}
                    >
                      <RefreshCw size={16} color="#111827" />
                      <Text style={styles.secondaryBtnText}>Não desbloqueou, tentar de novo</Text>
                    </TouchableOpacity>
                  </View>
                ) : (
                  <View style={styles.waitingBox}>
                    <ActivityIndicator size="small" color="#059669" />
                    <Text style={styles.waitingText}>
                      Aguardando confirmação do desbloqueio...
                    </Text>
                  </View>
                )}
              </>
            )}

            {/* STEP 5: IGNITION OFF */}
            {curStep === 'ignition_off' && (
              <>
                <View style={styles.cardIconPrimary}>
                  <Power size={28} color="#374151" />
                </View>
                <Text style={styles.stepTag}>ETAPA 5 DE 5</Text>
                <Text style={styles.cardTitle}>Desligue a ignição</Text>
                <Text style={styles.cardBody}>
                  Desligue a chave do veículo <Text style={styles.bold}>{plate}</Text> e aguarde o
                  rastreador confirmar a ignição desligada.
                </Text>

                {!state?.step_timed_out ? (
                  <View style={styles.waitingBox}>
                    <ActivityIndicator size="small" color={COLORS.primary} />
                    <Text style={styles.waitingText}>
                      Aguardando rastreador... ({formatElapsed(state?.step_elapsed_sec ?? 0)})
                    </Text>
                  </View>
                ) : (
                  <View style={styles.btnStack}>
                    <View style={styles.warnBox}>
                      <AlertTriangle size={18} color="#B45309" />
                      <Text style={styles.warnBoxText}>
                        Tempo esgotado sem leitura nova com a ignição desligada.
                      </Text>
                    </View>
                    <TouchableOpacity
                      style={styles.primaryBtn}
                      disabled={!!acting}
                      onPress={() => sendAction({ action: 'retry' }, 'retry')}
                    >
                      <Text style={styles.primaryBtnText}>Tentar de novo</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.secondaryBtn}
                      disabled={!!acting}
                      onPress={() => sendAction({ action: 'fail_step' }, 'fail_step')}
                    >
                      <Text style={styles.secondaryBtnText}>Marcar como falha e concluir</Text>
                    </TouchableOpacity>
                  </View>
                )}
              </>
            )}

            {/* Fazer depois (only when NOT blocked!) */}
            {!blockedByTest && (
              <TouchableOpacity
                style={[styles.ghostBtn, { marginTop: 14 }]}
                activeOpacity={0.7}
                delayPressIn={0}
                hitSlop={{ top: 10, bottom: 10, left: 12, right: 12 }}
                disabled={!!acting}
                onPress={() => sendAction({ action: 'postpone' }, 'postpone')}
              >
                {acting === 'postpone' ? (
                  <ActivityIndicator size="small" color="#374151" />
                ) : (
                  <Text style={styles.ghostBtnText} maxFontSizeMultiplier={FONT_SCALE.compact}>
                    Fazer depois
                  </Text>
                )}
              </TouchableOpacity>
            )}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#0B0B0B',
  },
  loadingRoot: {
    flex: 1,
    backgroundColor: '#0B0B0B',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 12,
  },
  loadingText: {
    fontFamily: FONTS.medium,
    fontSize: 14,
    color: '#D1D5DB',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingBottom: 12,
    gap: 10,
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.1)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  iconBtnPlaceholder: {
    width: 40,
    height: 40,
  },
  speakBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: COLORS.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerCenter: {
    flex: 1,
    alignItems: 'center',
  },
  headerTitle: {
    fontFamily: FONTS.bold,
    fontSize: 16,
    color: '#FFFFFF',
  },
  headerSub: {
    fontFamily: FONTS.medium,
    fontSize: 12.5,
    color: '#9CA3AF',
    marginTop: 2,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 8,
    gap: 14,
  },
  queueBadge: {
    alignSelf: 'center',
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  queueBadgeText: {
    fontFamily: FONTS.medium,
    fontSize: 12,
    color: '#E5E7EB',
  },
  progressRow: {
    flexDirection: 'row',
    gap: 6,
  },
  progressChip: {
    flex: 1,
    backgroundColor: '#1F2937',
    borderRadius: 12,
    paddingVertical: 8,
    paddingHorizontal: 4,
    alignItems: 'center',
  },
  progressActive: {
    backgroundColor: COLORS.primary,
  },
  progressPassed: {
    backgroundColor: '#059669',
  },
  progressFailed: {
    backgroundColor: '#DC2626',
  },
  progressNum: {
    fontFamily: FONTS.bold,
    fontSize: 13,
    color: '#9CA3AF',
  },
  progressLabel: {
    fontFamily: FONTS.medium,
    fontSize: 9.5,
    color: '#9CA3AF',
    marginTop: 2,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: 'rgba(220,38,38,0.2)',
    borderWidth: 1,
    borderColor: 'rgba(248,113,113,0.45)',
    borderRadius: 14,
    padding: 12,
  },
  errorBoxText: {
    flex: 1,
    fontFamily: FONTS.medium,
    fontSize: 13,
    color: '#FEE2E2',
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 22,
    gap: 12,
  },
  dangerCard: {
    borderWidth: 2,
    borderColor: '#EF4444',
  },
  cardIconPrimary: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: 'rgba(220,38,38,0.1)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  cardIconDanger: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: '#FEE2E2',
    justifyContent: 'center',
    alignItems: 'center',
  },
  cardIconSuccess: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: '#D1FAE5',
    justifyContent: 'center',
    alignItems: 'center',
  },
  cardIconWarn: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: '#FEF3C7',
    justifyContent: 'center',
    alignItems: 'center',
  },
  stepTag: {
    fontFamily: FONTS.bold,
    fontSize: 11.5,
    letterSpacing: 1,
    color: COLORS.primary,
  },
  cardTitle: {
    fontFamily: FONTS.bold,
    fontSize: 22,
    color: '#111827',
    lineHeight: 28,
  },
  cardBody: {
    fontFamily: FONTS.regular,
    fontSize: 14.5,
    color: '#4B5563',
    lineHeight: 21,
  },
  bold: {
    fontFamily: FONTS.bold,
    color: '#111827',
  },
  questionText: {
    fontFamily: FONTS.semiBold,
    fontSize: 15,
    color: '#111827',
    marginTop: 4,
  },
  warnBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: '#FEF3C7',
    borderRadius: 12,
    padding: 12,
  },
  warnBoxText: {
    flex: 1,
    fontFamily: FONTS.medium,
    fontSize: 13,
    color: '#92400E',
    lineHeight: 19,
  },
  waitingBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: '#F3F4F6',
    borderRadius: 14,
    paddingVertical: 16,
    paddingHorizontal: 14,
    marginTop: 4,
  },
  waitingText: {
    fontFamily: FONTS.semiBold,
    fontSize: 14,
    color: '#374151',
  },
  mapFrame: {
    height: 190,
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: '#E5E7EB',
  },
  mapPin: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: COLORS.primary,
    borderWidth: 3,
    borderColor: '#FFFFFF',
  },
  addressBox: {
    backgroundColor: '#F9FAFB',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    padding: 12,
  },
  addressLabel: {
    fontFamily: FONTS.medium,
    fontSize: 11.5,
    color: '#6B7280',
  },
  addressText: {
    fontFamily: FONTS.semiBold,
    fontSize: 14,
    color: '#111827',
    marginTop: 3,
  },
  summaryList: {
    gap: 8,
    marginVertical: 4,
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F9FAFB',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  summaryLabel: {
    fontFamily: FONTS.medium,
    fontSize: 14,
    color: '#111827',
  },
  summaryBadge: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  summaryBadgeOk: {
    backgroundColor: '#D1FAE5',
  },
  summaryBadgeFail: {
    backgroundColor: '#FEE2E2',
  },
  summaryBadgeText: {
    fontFamily: FONTS.bold,
    fontSize: 12,
  },
  btnStack: {
    gap: 10,
    marginTop: 6,
  },
  primaryBtn: {
    height: 52,
    borderRadius: 14,
    backgroundColor: COLORS.primary,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
  },
  dangerBtn: {
    backgroundColor: '#DC2626',
  },
  successBtn: {
    backgroundColor: '#059669',
  },
  primaryBtnText: {
    fontFamily: FONTS.bold,
    fontSize: 15.5,
    color: '#FFFFFF',
  },
  darkBtn: {
    height: 52,
    borderRadius: 14,
    backgroundColor: '#111827',
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
  },
  darkBtnText: {
    fontFamily: FONTS.bold,
    fontSize: 15.5,
    color: '#FFFFFF',
  },
  secondaryBtn: {
    height: 48,
    borderRadius: 14,
    backgroundColor: '#F3F4F6',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
  },
  secondaryBtnText: {
    fontFamily: FONTS.semiBold,
    fontSize: 14.5,
    color: '#111827',
  },
  ghostBtn: {
    minHeight: 46,
    borderRadius: 14,
    backgroundColor: '#F3F4F6',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    justifyContent: 'center',
    alignItems: 'center',
  },
  ghostBtnText: {
    fontFamily: FONTS.semiBold,
    fontSize: 14.5,
    color: '#374151',
  },
});
