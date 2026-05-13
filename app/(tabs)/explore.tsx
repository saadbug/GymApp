import * as Haptics from 'expo-haptics';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { WorkoutHowToPanel } from '@/components/workout-how-to';
import { GymTheme } from '@/constants/gymTheme';
import { useToast } from '@/context/ToastContext';
import { useGymUser } from '@/hooks/useGymUser';
import { friendlyFirebaseMessage } from '@/lib/firebaseErrors';
import { exercises } from '@/lib/gym';
import { repoSaveWorkout } from '@/lib/gymRepository';

const REST_SECONDS = 30;

const C = {
  bg: '#f6f8f7',
  surface: '#ffffff',
  text: '#121714',
  muted: '#6d7471',
  subtle: '#8a9490',
  border: '#e4eae6',
  borderStrong: '#d7ddda',
  accent: '#4a8f6f',
  accentDark: '#2f7d59',
  accentSoft: '#e6f0eb',
  danger: '#be3f4f',
};

interface SetData {
  id: string;
  reps: string;
  weight: string;
  rpe: number;
}

interface ExerciseBlock {
  id: string;
  name: string;
  sets: SetData[];
}

function generateId() {
  return Math.random().toString(36).substring(2, 9);
}

function formatClock(totalSec: number) {
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
}

export default function LogScreen() {
  const toast = useToast();
  const { ready, backend, isCloud } = useGymUser();

  const [exerciseBlocks, setExerciseBlocks] = useState<ExerciseBlock[]>([
    {
      id: generateId(),
      name: 'Bench Press',
      sets: [
        { id: generateId(), reps: '10', weight: '60', rpe: 7 },
        { id: generateId(), reps: '8', weight: '65', rpe: 8 },
        { id: generateId(), reps: '6', weight: '70', rpe: 9 },
      ],
    },
  ]);
  const [unit, setUnit] = useState<'kg' | 'lb'>('kg');
  const [saving, setSaving] = useState(false);
  const [openDropdownId, setOpenDropdownId] = useState<string | null>(null);

  const sessionClockRef = useRef({
    startedAt: 0,
    pausedMs: 0,
    pauseStartedAt: null as number | null,
  });
  const [sessionPhase, setSessionPhase] = useState<'idle' | 'running' | 'paused'>('idle');
  const [elapsedSec, setElapsedSec] = useState(0);

  const [restSecondsLeft, setRestSecondsLeft] = useState<number | null>(null);

  const canSave = useMemo(() => {
    return exerciseBlocks.some((block) => block.sets.length > 0);
  }, [exerciseBlocks]);

  useEffect(() => {
    if (sessionPhase !== 'running') {
      return;
    }
    const tick = () => {
      const { startedAt, pausedMs, pauseStartedAt } = sessionClockRef.current;
      let extraPause = 0;
      if (pauseStartedAt) {
        extraPause = Date.now() - pauseStartedAt;
      }
      const sec = Math.floor((Date.now() - startedAt - pausedMs - extraPause) / 1000);
      setElapsedSec(Math.max(0, sec));
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [sessionPhase]);

  useEffect(() => {
    if (restSecondsLeft === null || restSecondsLeft <= 0) {
      return;
    }
    const id = setTimeout(() => {
      setRestSecondsLeft((prev) => {
        if (prev === null || prev <= 1) {
          void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          return null;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearTimeout(id);
  }, [restSecondsLeft]);

  const startSession = useCallback(() => {
    sessionClockRef.current = {
      startedAt: Date.now(),
      pausedMs: 0,
      pauseStartedAt: null,
    };
    setElapsedSec(0);
    setSessionPhase('running');
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
  }, []);

  const pauseSession = useCallback(() => {
    if (sessionPhase !== 'running') {
      return;
    }
    sessionClockRef.current.pauseStartedAt = Date.now();
    setSessionPhase('paused');
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  }, [sessionPhase]);

  const resumeSession = useCallback(() => {
    if (sessionPhase !== 'paused') {
      return;
    }
    const { pauseStartedAt } = sessionClockRef.current;
    if (pauseStartedAt) {
      sessionClockRef.current.pausedMs += Date.now() - pauseStartedAt;
      sessionClockRef.current.pauseStartedAt = null;
    }
    setSessionPhase('running');
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  }, [sessionPhase]);

  const resetSessionClock = useCallback(() => {
    sessionClockRef.current = { startedAt: 0, pausedMs: 0, pauseStartedAt: null };
    setElapsedSec(0);
    setSessionPhase('idle');
  }, []);

  const confirmEndSession = useCallback(() => {
    if (sessionPhase === 'idle') {
      return;
    }
    Alert.alert(
      'End workout?',
      'The session timer will stop. Your logged sets stay on screen until you save or clear.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'End session',
          style: 'destructive',
          onPress: () => {
            resetSessionClock();
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          },
        },
      ]
    );
  }, [sessionPhase, resetSessionClock]);

  const triggerRest = useCallback(() => {
    setRestSecondsLeft(REST_SECONDS);
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
  }, []);

  const skipRest = useCallback(() => {
    setRestSecondsLeft(null);
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  }, []);

  const addExerciseFromCatalog = useCallback((movementName: string) => {
    setExerciseBlocks((prev) => [
      ...prev,
      {
        id: generateId(),
        name: movementName,
        sets: [{ id: generateId(), reps: '10', weight: '60', rpe: 7 }],
      },
    ]);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  }, []);

  const addExerciseBlock = () => {
    setExerciseBlocks((prev) => [
      ...prev,
      {
        id: generateId(),
        name: 'Squat',
        sets: [{ id: generateId(), reps: '10', weight: '60', rpe: 7 }],
      },
    ]);
  };

  const removeExerciseBlock = (blockId: string) => {
    setExerciseBlocks((prev) => prev.filter((block) => block.id !== blockId));
  };

  const updateExerciseName = (blockId: string, name: string) => {
    setExerciseBlocks((prev) =>
      prev.map((block) => (block.id === blockId ? { ...block, name } : block))
    );
    setOpenDropdownId(null);
  };

  const toggleDropdown = (blockId: string) => {
    setOpenDropdownId((prev) => (prev === blockId ? null : blockId));
  };

  const addSet = (blockId: string) => {
    setExerciseBlocks((prev) =>
      prev.map((block) => {
        if (block.id !== blockId) {
          return block;
        }

        const lastSet = block.sets[block.sets.length - 1];
        return {
          ...block,
          sets: [
            ...block.sets,
            {
              id: generateId(),
              reps: lastSet?.reps ?? '10',
              weight: lastSet?.weight ?? '60',
              rpe: lastSet?.rpe ?? 7,
            },
          ],
        };
      })
    );
  };

  const removeSet = (blockId: string, setId: string) => {
    setExerciseBlocks((prev) =>
      prev.map((block) => {
        if (block.id !== blockId || block.sets.length === 1) {
          return block;
        }

        return {
          ...block,
          sets: block.sets.filter((set) => set.id !== setId),
        };
      })
    );
  };

  const updateSetField = (
    blockId: string,
    setId: string,
    field: 'weight' | 'reps',
    value: string
  ) => {
    setExerciseBlocks((prev) =>
      prev.map((block) => {
        if (block.id !== blockId) {
          return block;
        }

        return {
          ...block,
          sets: block.sets.map((set) => (set.id === setId ? { ...set, [field]: value } : set)),
        };
      })
    );
  };

  const updateSetRpe = (blockId: string, setId: string, value: number) => {
    setExerciseBlocks((prev) =>
      prev.map((block) => {
        if (block.id !== blockId) {
          return block;
        }

        return {
          ...block,
          sets: block.sets.map((set) => (set.id === setId ? { ...set, rpe: value } : set)),
        };
      })
    );
  };

  const handleSaveSession = async () => {
    if (!canSave || saving) {
      return;
    }
    if (!ready || !backend) {
      toast.show('Still starting up — try again in a moment.', 'info');
      return;
    }

    for (const block of exerciseBlocks) {
      for (const set of block.sets) {
        const reps = Number(set.reps.replace(',', '.'));
        const weight = Number(set.weight.replace(',', '.'));
        if (!Number.isFinite(reps) || reps < 0 || reps > 999) {
          toast.show(`Check reps for ${block.name} (use 0–999).`, 'error');
          return;
        }
        if (!Number.isFinite(weight) || weight < 0 || weight > 2000) {
          toast.show(`Check weight for ${block.name}.`, 'error');
          return;
        }
      }
    }

    const payload = exerciseBlocks.map((block) => ({
      name: block.name,
      sets: block.sets.map((set) => ({
        reps: Math.round(Number(set.reps.replace(',', '.')) || 0),
        weight: Number(set.weight.replace(',', '.')) || 0,
        rpe: set.rpe,
      })),
    }));

    const sessionDurationSec = elapsedSec > 0 ? elapsedSec : undefined;

    setSaving(true);
    try {
      await repoSaveWorkout(backend, {
        unit,
        exercises: payload,
        ...(sessionDurationSec !== undefined ? { sessionDurationSec } : {}),
      });
      toast.show(
        isCloud ? 'Workout saved to the cloud.' : 'Workout saved on this device.',
        'success'
      );
      resetSessionClock();
      setRestSecondsLeft(null);
    } catch (error: unknown) {
      toast.show(friendlyFirebaseMessage(error, 'Could not save this workout.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const sessionStatusLabel =
    sessionPhase === 'idle'
      ? 'Ready'
      : sessionPhase === 'paused'
        ? 'Paused'
        : 'Live';

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <ScrollView
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag">
        {ready && !isCloud ? (
          <View style={styles.syncBanner} accessibilityRole="text">
            <Text style={styles.syncBannerTitle}>Device storage</Text>
            <Text style={styles.syncBannerBody}>
              Sessions save on this phone without a cloud account. Connect cloud from the Member tab if your Firebase
              project allows anonymous sign-in.
            </Text>
          </View>
        ) : null}

        <View style={styles.hero}>
          <View style={styles.heroTop}>
            <View>
              <Text style={styles.kicker}>Workout</Text>
              <Text style={styles.title}>Log session</Text>
            </View>
            <Pressable
              onPress={() => setUnit((prev) => (prev === 'kg' ? 'lb' : 'kg'))}
              style={styles.unitPill}
              accessibilityRole="button"
              accessibilityLabel={`Weight unit ${unit}`}>
              <Text style={styles.unitText}>{unit.toUpperCase()}</Text>
            </Pressable>
          </View>

          <View style={styles.sessionCard}>
            <View style={styles.sessionCardHeader}>
              <View style={styles.sessionTitleRow}>
                <Text style={styles.sessionLabel}>Session timer</Text>
                <View
                  style={[
                    styles.statusDot,
                    sessionPhase === 'running' && styles.statusDotLive,
                    sessionPhase === 'paused' && styles.statusDotPaused,
                  ]}
                />
                <Text style={styles.sessionStatus}>{sessionStatusLabel}</Text>
              </View>
              <Text style={styles.sessionHint}>
                Start when you begin training; rest countdown runs after each set.
              </Text>
            </View>

            <Text style={styles.bigClock}>{formatClock(elapsedSec)}</Text>

            <View style={styles.sessionButtons}>
              {sessionPhase === 'idle' ? (
                <Pressable onPress={startSession} style={styles.primaryBtn}>
                  <Text style={styles.primaryBtnText}>Start workout</Text>
                </Pressable>
              ) : (
                <>
                  <View style={styles.sessionBtnRow}>
                    {sessionPhase === 'running' ? (
                      <Pressable onPress={pauseSession} style={styles.secondaryBtn}>
                        <Text style={styles.secondaryBtnText}>Pause</Text>
                      </Pressable>
                    ) : (
                      <Pressable onPress={resumeSession} style={styles.secondaryBtn}>
                        <Text style={styles.secondaryBtnText}>Resume</Text>
                      </Pressable>
                    )}
                    <Pressable onPress={confirmEndSession} style={styles.dangerOutlineBtn}>
                      <Text style={styles.dangerOutlineText}>End</Text>
                    </Pressable>
                  </View>
                </>
              )}
            </View>
          </View>
        </View>

        <Text style={styles.sectionTitle}>Exercises</Text>

        {exerciseBlocks.map((block, blockIndex) => (
          <View key={block.id} style={styles.blockCard}>
            <View style={styles.blockHeader}>
              <Text style={styles.blockIndex}>Exercise {blockIndex + 1}</Text>
              <Pressable onPress={() => removeExerciseBlock(block.id)} hitSlop={8}>
                <Text style={styles.removeText}>Remove</Text>
              </Pressable>
            </View>

            <Text style={styles.inputLabel}>Movement</Text>
            <View style={styles.dropdownContainer}>
              <Pressable
                onPress={() => toggleDropdown(block.id)}
                style={styles.dropdownButton}
                accessibilityRole="button">
                <Text style={styles.dropdownButtonText}>{block.name}</Text>
                <Text style={styles.dropdownIcon}>{openDropdownId === block.id ? '▲' : '▼'}</Text>
              </Pressable>

              {openDropdownId === block.id && (
                <View style={styles.dropdownList}>
                  <ScrollView style={styles.dropdownScroll} nestedScrollEnabled>
                    {exercises.map((name) => (
                      <Pressable
                        key={`${block.id}-${name}`}
                        onPress={() => updateExerciseName(block.id, name)}
                        style={[styles.dropdownItem, block.name === name && styles.dropdownItemActive]}>
                        <Text
                          style={[
                            styles.dropdownItemText,
                            block.name === name && styles.dropdownItemTextActive,
                          ]}>
                          {name}
                        </Text>
                        {block.name === name ? <Text style={styles.checkmark}>✓</Text> : null}
                      </Pressable>
                    ))}
                  </ScrollView>
                </View>
              )}
            </View>

            <View style={styles.tableHead}>
              <Text style={[styles.th, styles.thSet]}>#</Text>
              <Text style={[styles.th, styles.thFlex]}>Weight ({unit})</Text>
              <Text style={[styles.th, styles.thFlex]}>Reps</Text>
              <Text style={[styles.th, styles.thRpe]}>RPE</Text>
              <Text style={[styles.th, styles.thDel]} />
            </View>

            {block.sets.map((set, setIndex) => (
              <View key={set.id} style={styles.setBlock}>
                <View style={styles.setRow}>
                  <Text style={styles.setNumber}>{setIndex + 1}</Text>
                  <TextInput
                    value={set.weight}
                    onChangeText={(value) => updateSetField(block.id, set.id, 'weight', value)}
                    keyboardType="decimal-pad"
                    style={styles.numberInput}
                    placeholder="—"
                    placeholderTextColor={C.subtle}
                  />
                  <TextInput
                    value={set.reps}
                    onChangeText={(value) => updateSetField(block.id, set.id, 'reps', value)}
                    keyboardType="number-pad"
                    style={styles.numberInput}
                    placeholder="—"
                    placeholderTextColor={C.subtle}
                  />
                  <View style={styles.rpeWrap}>
                    <Pressable
                      onPress={() => updateSetRpe(block.id, set.id, Math.max(1, set.rpe - 1))}
                      style={styles.rpeButton}>
                      <Text style={styles.rpeButtonText}>−</Text>
                    </Pressable>
                    <Text style={styles.rpeValue}>{set.rpe}</Text>
                    <Pressable
                      onPress={() => updateSetRpe(block.id, set.id, Math.min(10, set.rpe + 1))}
                      style={styles.rpeButton}>
                      <Text style={styles.rpeButtonText}>+</Text>
                    </Pressable>
                  </View>
                  {block.sets.length > 1 ? (
                    <Pressable onPress={() => removeSet(block.id, set.id)} hitSlop={6}>
                      <Text style={styles.removeSet}>×</Text>
                    </Pressable>
                  ) : (
                    <View style={styles.removeSetPlaceholder} />
                  )}
                </View>
                <Pressable
                  onPress={triggerRest}
                  style={styles.restRowBtn}
                  accessibilityLabel={`Start ${REST_SECONDS} second rest after set ${setIndex + 1}`}>
                  <Text style={styles.restRowBtnText}>Set done — start {REST_SECONDS}s rest</Text>
                </Pressable>
              </View>
            ))}

            <Text style={styles.restHintBlock}>
              After each set, tap the button above to start the rest countdown ({REST_SECONDS}s).
            </Text>

            <Pressable onPress={() => addSet(block.id)} style={styles.addSetBtn}>
              <Text style={styles.addSetBtnText}>+ Add set</Text>
            </Pressable>
          </View>
        ))}

        <Pressable onPress={addExerciseBlock} style={styles.addExerciseButton}>
          <Text style={styles.addExerciseText}>+ Add exercise</Text>
        </Pressable>

        <Pressable
          onPress={handleSaveSession}
          disabled={!canSave || saving}
          style={[styles.saveButton, (!canSave || saving) && styles.disabledButton]}>
          <Text style={styles.saveButtonText}>{saving ? 'Saving…' : 'Save session'}</Text>
        </Pressable>

        <WorkoutHowToPanel gymExerciseNames={exercises} onAddToWorkoutLog={addExerciseFromCatalog} />
      </ScrollView>

      <Modal transparent visible={restSecondsLeft !== null} animationType="fade">
        <View style={styles.restOverlay}>
          <View style={styles.restCard}>
            <Text style={styles.restTitle}>Rest</Text>
            <Text style={styles.restBigTime}>
              {restSecondsLeft !== null ? formatClock(restSecondsLeft) : '00:00'}
            </Text>
            <Text style={styles.restSub}>
              Next set when you&apos;re ready — default {REST_SECONDS}s between sets.
            </Text>
            <View style={styles.restProgressTrack}>
              <View
                style={[
                  styles.restProgressFill,
                  {
                    width:
                      restSecondsLeft !== null
                        ? `${(restSecondsLeft / REST_SECONDS) * 100}%`
                        : '0%',
                  },
                ]}
              />
            </View>
            <Pressable onPress={skipRest} style={styles.skipRestBtn}>
              <Text style={styles.skipRestText}>Skip rest</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: C.bg,
  },
  container: {
    padding: 16,
    paddingBottom: 40,
    gap: 12,
  },
  syncBanner: {
    backgroundColor: GymTheme.warningBg,
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: GymTheme.warningBorder,
    gap: 4,
  },
  syncBannerTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: GymTheme.warningText,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  syncBannerBody: {
    fontSize: 12,
    lineHeight: 17,
    color: GymTheme.warningText,
  },
  hero: {
    gap: 12,
  },
  heroTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  kicker: {
    fontSize: 12,
    fontWeight: '600',
    color: C.accentDark,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
  title: {
    marginTop: 4,
    fontSize: 24,
    fontWeight: '700',
    color: C.text,
  },
  unitPill: {
    backgroundColor: C.accentSoft,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: C.border,
  },
  unitText: {
    fontSize: 12,
    fontWeight: '700',
    color: C.accentDark,
  },
  sessionCard: {
    backgroundColor: C.surface,
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: C.border,
    shadowColor: '#0f2318',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 12,
    elevation: 2,
  },
  sessionCardHeader: {
    marginBottom: 8,
  },
  sessionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  sessionLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: C.text,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: C.borderStrong,
  },
  statusDotLive: {
    backgroundColor: C.accent,
  },
  statusDotPaused: {
    backgroundColor: '#c9a227',
  },
  sessionStatus: {
    fontSize: 12,
    fontWeight: '600',
    color: C.muted,
  },
  sessionHint: {
    marginTop: 6,
    fontSize: 12,
    color: C.subtle,
    lineHeight: 17,
  },
  bigClock: {
    fontSize: 44,
    fontWeight: '700',
    color: C.accentDark,
    letterSpacing: 1,
    marginVertical: 10,
    fontVariant: ['tabular-nums'],
  },
  sessionButtons: {
    marginTop: 4,
  },
  sessionBtnRow: {
    flexDirection: 'row',
    gap: 10,
  },
  primaryBtn: {
    backgroundColor: C.accentDark,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
  },
  primaryBtnText: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '700',
  },
  secondaryBtn: {
    flex: 1,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: C.borderStrong,
    backgroundColor: C.bg,
    paddingVertical: 13,
    alignItems: 'center',
  },
  secondaryBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: C.text,
  },
  dangerOutlineBtn: {
    flex: 1,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#e8b4bc',
    backgroundColor: '#fff8f8',
    paddingVertical: 13,
    alignItems: 'center',
  },
  dangerOutlineText: {
    fontSize: 14,
    fontWeight: '700',
    color: C.danger,
  },
  sectionTitle: {
    marginTop: 6,
    fontSize: 14,
    fontWeight: '700',
    color: C.muted,
    letterSpacing: 0.3,
  },
  blockCard: {
    backgroundColor: C.surface,
    borderRadius: 18,
    padding: 16,
    gap: 10,
    borderWidth: 1,
    borderColor: C.border,
  },
  blockHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  blockIndex: {
    fontSize: 11,
    fontWeight: '700',
    color: C.accent,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  inputLabel: {
    fontSize: 12,
    color: C.muted,
    fontWeight: '600',
    marginBottom: -4,
  },
  removeText: {
    color: C.danger,
    fontSize: 13,
    fontWeight: '600',
  },
  dropdownContainer: {
    position: 'relative',
    zIndex: 1000,
  },
  dropdownButton: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: C.bg,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: C.borderStrong,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  dropdownButtonText: {
    fontSize: 15,
    color: C.text,
    fontWeight: '600',
  },
  dropdownIcon: {
    fontSize: 12,
    color: C.muted,
  },
  dropdownList: {
    position: 'absolute',
    top: 48,
    left: 0,
    right: 0,
    backgroundColor: C.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: C.borderStrong,
    maxHeight: 200,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 4,
    zIndex: 1001,
  },
  dropdownScroll: {
    maxHeight: 200,
  },
  dropdownItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
  },
  dropdownItemActive: {
    backgroundColor: C.accentSoft,
  },
  dropdownItemText: {
    fontSize: 14,
    color: '#43514b',
  },
  dropdownItemTextActive: {
    color: C.accentDark,
    fontWeight: '600',
  },
  checkmark: {
    fontSize: 14,
    color: C.accentDark,
    fontWeight: '700',
  },
  tableHead: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 2,
    marginTop: 8,
    gap: 6,
  },
  th: {
    fontSize: 10,
    fontWeight: '700',
    color: C.subtle,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  thSet: { width: 18 },
  thFlex: { flex: 1 },
  thRpe: { width: 72, textAlign: 'center' },
  thDel: { width: 28 },
  setBlock: {
    marginBottom: 6,
    gap: 6,
  },
  setRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 8,
  },
  setNumber: {
    width: 18,
    fontSize: 13,
    color: C.muted,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  numberInput: {
    flex: 1,
    backgroundColor: C.bg,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 10,
    fontSize: 15,
    color: C.text,
    borderWidth: 1,
    borderColor: C.border,
    fontVariant: ['tabular-nums'],
  },
  rpeWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    width: 72,
    justifyContent: 'center',
  },
  rpeButton: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: C.bg,
    borderWidth: 1,
    borderColor: C.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rpeButtonText: {
    fontSize: 16,
    color: '#43514b',
    fontWeight: '700',
  },
  rpeValue: {
    width: 22,
    textAlign: 'center',
    fontSize: 13,
    fontWeight: '700',
    color: C.accentDark,
    fontVariant: ['tabular-nums'],
  },
  restRowBtn: {
    marginLeft: 24,
    borderRadius: 10,
    backgroundColor: C.accentSoft,
    borderWidth: 1,
    borderColor: C.border,
    paddingVertical: 10,
    paddingHorizontal: 12,
    alignItems: 'center',
  },
  restRowBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: C.accentDark,
  },
  removeSet: {
    width: 22,
    textAlign: 'center',
    fontSize: 18,
    color: C.danger,
    fontWeight: '600',
  },
  removeSetPlaceholder: {
    width: 22,
  },
  restHintBlock: {
    marginTop: 4,
    fontSize: 11,
    color: C.subtle,
    lineHeight: 15,
  },
  addSetBtn: {
    marginTop: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: C.borderStrong,
    borderStyle: 'dashed',
    paddingVertical: 11,
    alignItems: 'center',
    backgroundColor: C.bg,
  },
  addSetBtnText: {
    color: C.accentDark,
    fontSize: 13,
    fontWeight: '700',
  },
  addExerciseButton: {
    borderRadius: 14,
    borderWidth: 2,
    borderColor: '#c7cfca',
    borderStyle: 'dashed',
    paddingVertical: 14,
    alignItems: 'center',
    backgroundColor: C.surface,
  },
  addExerciseText: {
    color: '#43514b',
    fontSize: 14,
    fontWeight: '700',
  },
  saveButton: {
    borderRadius: 14,
    backgroundColor: C.accentDark,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 4,
  },
  saveButtonText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '700',
  },
  disabledButton: {
    opacity: 0.45,
  },
  restOverlay: {
    flex: 1,
    backgroundColor: 'rgba(18, 39, 28, 0.45)',
    justifyContent: 'flex-end',
    padding: 16,
    paddingBottom: 28,
  },
  restCard: {
    backgroundColor: C.surface,
    borderRadius: 22,
    padding: 22,
    borderWidth: 1,
    borderColor: C.border,
    alignItems: 'center',
  },
  restTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: C.accent,
    letterSpacing: 2,
    textTransform: 'uppercase',
  },
  restBigTime: {
    marginTop: 10,
    fontSize: 56,
    fontWeight: '700',
    color: C.accentDark,
    fontVariant: ['tabular-nums'],
  },
  restSub: {
    marginTop: 8,
    fontSize: 13,
    color: C.muted,
    textAlign: 'center',
    lineHeight: 19,
    paddingHorizontal: 8,
  },
  restProgressTrack: {
    marginTop: 18,
    height: 6,
    width: '100%',
    borderRadius: 4,
    backgroundColor: C.border,
    overflow: 'hidden',
  },
  restProgressFill: {
    height: '100%',
    borderRadius: 4,
    backgroundColor: C.accent,
  },
  skipRestBtn: {
    marginTop: 18,
    paddingVertical: 12,
    paddingHorizontal: 24,
  },
  skipRestText: {
    fontSize: 15,
    fontWeight: '700',
    color: C.accentDark,
  },
});
