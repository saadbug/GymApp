import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { onAuthStateChanged, signInAnonymously, signOut } from 'firebase/auth';
import Svg, { Circle, Line, Polyline, Text as SvgText } from 'react-native-svg';

import { auth } from '@/firebaseConfig';
import {
  addWeightProgress,
  calculateTargets,
  defaultProfile,
  Goal,
  getUserProfile,
  listWeightProgress,
  saveUserProfile,
  UserProfile,
  WeightProgressEntry,
} from '@/lib/gym';

const goalOptions: { value: Goal; label: string }[] = [
  { value: 'bulk', label: 'Bulk' },
  { value: 'maintain', label: 'Maingain' },
  { value: 'cut', label: 'Cut' },
];

function formatShortDate(iso: string) {
  const [y, m, d] = iso.split('-');
  if (!m || !d) {
    return iso;
  }
  return `${m}/${d}`;
}

function WeightTimelineChart({ entries }: { entries: WeightProgressEntry[] }) {
  const chartWidth = Dimensions.get('window').width - 64;
  const chartHeight = 140;

  const sorted = useMemo(
    () => [...entries].sort((a, b) => a.date.localeCompare(b.date)),
    [entries]
  );

  const points = useMemo(() => {
    if (sorted.length === 0) {
      return [];
    }
    const weights = sorted.map((e) => e.weightKg);
    const minW = Math.min(...weights);
    const maxW = Math.max(...weights);
    const span = maxW - minW || 1;
    const pad = span * 0.12 || 2;
    const lo = minW - pad;
    const hi = maxW + pad;
    const denom = hi - lo || 1;
    const innerW = chartWidth - 40;
    const n = sorted.length;
    return sorted.map((e, i) => {
      const x = n === 1 ? chartWidth / 2 : 20 + (i / Math.max(1, n - 1)) * innerW;
      const y = chartHeight - 18 - ((e.weightKg - lo) / denom) * (chartHeight - 36);
      return { x, y, weight: e.weightKg, date: e.date };
    });
  }, [sorted, chartWidth, chartHeight]);

  if (sorted.length === 0) {
    return (
      <Text style={styles.timelineEmpty}>Save a weight entry to see your trend line.</Text>
    );
  }

  const poly = points.map((p) => `${p.x},${p.y}`).join(' ');

  return (
    <View style={styles.chartWrap}>
      <Svg width={chartWidth} height={chartHeight}>
        {[0, 0.25, 0.5, 0.75, 1].map((t) => {
          const y = 16 + t * (chartHeight - 36);
          return (
            <Line
              key={t}
              x1="16"
              y1={y}
              x2={chartWidth - 16}
              y2={y}
              stroke="#eef2ef"
              strokeWidth={1}
            />
          );
        })}
        {points.length > 1 ? (
          <Polyline points={poly} fill="none" stroke="#4a8f6f" strokeWidth={2.5} />
        ) : null}
        {points.map((p, index) => (
          <Circle
            key={`${p.date}-${index}`}
            cx={p.x}
            cy={p.y}
            r={6}
            fill="#2f7d59"
            stroke="#ffffff"
            strokeWidth={2}
          />
        ))}
        {points.map((p, index) => (
          <SvgText
            key={`lab-${p.date}-${index}`}
            x={p.x}
            y={chartHeight - 3}
            fontSize={9}
            fill="#6d7471"
            textAnchor="middle">
            {formatShortDate(p.date)}
          </SvgText>
        ))}
      </Svg>
    </View>
  );
}

export default function MemberScreen() {
  const [userUid, setUserUid] = useState<string | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [saving, setSaving] = useState(false);
  const [signingIn, setSigningIn] = useState(false);

  const [profile, setProfile] = useState<UserProfile>(defaultProfile);

  const [weightEntries, setWeightEntries] = useState<WeightProgressEntry[]>([]);
  const [loadingWeights, setLoadingWeights] = useState(false);
  const [progressWeightInput, setProgressWeightInput] = useState('');
  const [progressDate, setProgressDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [savingProgress, setSavingProgress] = useState(false);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setUserUid(user?.uid ?? null);

      if (!user) {
        setProfile(defaultProfile);
        setLoadingProfile(false);
        return;
      }

      try {
        const saved = await getUserProfile(user.uid);
        if (saved) {
          setProfile(saved);
        }
      } finally {
        setLoadingProfile(false);
      }
    });

    return unsubscribe;
  }, []);

  const refreshWeightTimeline = useCallback(async () => {
    if (!userUid) {
      setWeightEntries([]);
      return;
    }
    setLoadingWeights(true);
    try {
      const rows = await listWeightProgress(userUid);
      setWeightEntries(rows);
    } catch {
      setWeightEntries([]);
    } finally {
      setLoadingWeights(false);
    }
  }, [userUid]);

  useEffect(() => {
    void refreshWeightTimeline();
  }, [refreshWeightTimeline]);

  const canCalculate = useMemo(() => profile.weight > 0 && profile.height > 0, [profile]);

  const handleCalculateAndSave = async () => {
    if (!canCalculate) {
      Alert.alert('Missing data', 'Please enter valid height and weight values.');
      return;
    }

    // Auto sign-in anonymously if no user
    let uid = userUid;
    if (!uid) {
      setSigningIn(true);
      try {
        const result = await signInAnonymously(auth);
        uid = result.user.uid;
        setUserUid(uid);
      } catch (error: any) {
        Alert.alert('Sign-in failed', error?.message ?? 'Please try again.');
        setSigningIn(false);
        return;
      }
      setSigningIn(false);
    }

    const updated: UserProfile = {
      ...profile,
      targets: calculateTargets(profile.weight, profile.height, profile.goal),
    };

    setSaving(true);
    try {
      await saveUserProfile(uid, updated);
      setProfile(updated);
      Alert.alert('Saved', 'Targets updated and synced to Firestore.');
    } catch (error: any) {
      Alert.alert('Save failed', error?.message ?? 'Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleSignIn = async () => {
    setSigningIn(true);
    try {
      await signInAnonymously(auth);
      Alert.alert('Signed in', 'You can now save your profile.');
    } catch (error: any) {
      Alert.alert('Sign-in failed', error?.message ?? 'Please try again.');
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
  };

  const handleSaveWeightProgress = async () => {
    const w = Number(progressWeightInput);
    if (!userUid) {
      Alert.alert('Sign in required', 'Sign in to save weight progress.');
      return;
    }
    if (!progressDate || !/^\d{4}-\d{2}-\d{2}$/.test(progressDate)) {
      Alert.alert('Invalid date', 'Use YYYY-MM-DD.');
      return;
    }
    if (!Number.isFinite(w) || w <= 0 || w > 400) {
      Alert.alert('Invalid weight', 'Enter a realistic weight in kg.');
      return;
    }

    setSavingProgress(true);
    try {
      await addWeightProgress(userUid, w, progressDate);
      setProgressWeightInput('');
      await refreshWeightTimeline();
      Alert.alert('Saved', 'Progress point added to your timeline.');
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Could not save.';
      Alert.alert('Save failed', message);
    } finally {
      setSavingProgress(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <ScrollView contentContainerStyle={styles.container}>
        <Text style={styles.title}>Member</Text>

        <View style={styles.card}>
          <Text style={styles.section}>Account</Text>
          <Text style={styles.metaText}>
            {userUid ? `Signed in • ID: ${userUid.slice(0, 8)}...` : 'Not signed in'}
          </Text>
          <Text style={styles.helpText}>
            {userUid
              ? 'Your profile is saved to the cloud.'
              : 'Sign in to save your profile across devices.'}
          </Text>
          {!userUid ? (
            <Pressable
              disabled={signingIn}
              onPress={handleSignIn}
              style={[styles.primaryButton, signingIn && styles.disabledButton]}>
              <Text style={styles.primaryButtonText}>
                {signingIn ? 'Signing in...' : 'Sign In'}
              </Text>
            </Pressable>
          ) : (
            <Pressable onPress={handleSignOut} style={styles.secondaryButton}>
              <Text style={styles.secondaryButtonText}>Sign out</Text>
            </Pressable>
          )}
        </View>

        <View style={styles.card}>
          <Text style={styles.section}>Member Details</Text>
          <TextInput
            style={styles.input}
            placeholder="Full Name"
            value={profile.fullName}
            onChangeText={(value) => setProfile((prev) => ({ ...prev, fullName: value }))}
          />
          <TextInput
            style={styles.input}
            placeholder="Student ID"
            value={profile.studentId}
            onChangeText={(value) => setProfile((prev) => ({ ...prev, studentId: value }))}
          />
          <View style={styles.row}>
            <TextInput
              style={[styles.input, styles.halfInput]}
              keyboardType="numeric"
              placeholder="Weight (kg)"
              value={profile.weight ? String(profile.weight) : ''}
              onChangeText={(value) =>
                setProfile((prev) => ({ ...prev, weight: Number(value) || 0 }))
              }
            />
            <TextInput
              style={[styles.input, styles.halfInput]}
              keyboardType="numeric"
              placeholder="Height (cm)"
              value={profile.height ? String(profile.height) : ''}
              onChangeText={(value) =>
                setProfile((prev) => ({ ...prev, height: Number(value) || 0 }))
              }
            />
          </View>

          <Text style={styles.subLabel}>Goal</Text>
          <View style={styles.row}>
            {goalOptions.map((opt) => {
              const active = profile.goal === opt.value;
              return (
                <Pressable
                  key={opt.value}
                  onPress={() => setProfile((prev) => ({ ...prev, goal: opt.value }))}
                  style={[styles.goalChip, active && styles.goalChipActive]}>
                  <Text style={[styles.goalChipText, active && styles.goalChipTextActive]}>{opt.label}</Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={styles.subLabel}>Membership Plan</Text>
          <View style={styles.row}>
            <Pressable
              onPress={() => setProfile((prev) => ({ ...prev, membershipPlan: 'semester' }))}
              style={[
                styles.planCard,
                profile.membershipPlan === 'semester' && styles.planCardActive,
              ]}>
              <Text style={styles.planTitle}>Semesterly</Text>
              <Text style={styles.planSub}>6 months • Rs. 8,000</Text>
            </Pressable>
            <Pressable
              onPress={() => setProfile((prev) => ({ ...prev, membershipPlan: 'monthly' }))}
              style={[styles.planCard, profile.membershipPlan === 'monthly' && styles.planCardActive]}>
              <Text style={styles.planTitle}>Monthly</Text>
              <Text style={styles.planSub}>1 month • Rs. 2,000</Text>
            </Pressable>
          </View>

          <Pressable
            disabled={saving || loadingProfile || signingIn}
            onPress={handleCalculateAndSave}
            style={[styles.primaryButton, (saving || loadingProfile || signingIn) && styles.disabledButton]}>
            <Text style={styles.primaryButtonText}>
              {saving ? 'Saving...' : signingIn ? 'Signing in...' : 'Save profile'}
            </Text>
          </Pressable>
        </View>

        <View style={styles.card}>
          <Text style={styles.section}>Weight timeline</Text>
          <Text style={styles.helpText}>
            Log weigh-ins over time to see how your bodyweight changes. Stored with your member account.
          </Text>

          <View style={styles.weightInputRow}>
            <TextInput
              style={[styles.input, styles.weightField]}
              keyboardType="decimal-pad"
              placeholder="Weight (kg)"
              value={progressWeightInput}
              onChangeText={setProgressWeightInput}
            />
            <TextInput
              style={[styles.input, styles.dateField]}
              placeholder="YYYY-MM-DD"
              value={progressDate}
              onChangeText={setProgressDate}
            />
          </View>

          <Pressable
            disabled={!userUid || savingProgress}
            onPress={handleSaveWeightProgress}
            style={[styles.secondaryButton, (!userUid || savingProgress) && styles.disabledButton]}>
            <Text style={styles.secondaryButtonText}>
              {savingProgress ? 'Saving…' : 'Save progress point'}
            </Text>
          </Pressable>

          {loadingWeights ? (
            <ActivityIndicator style={{ marginTop: 8 }} size="small" color="#2f7d59" />
          ) : (
            <>
              <WeightTimelineChart entries={weightEntries} />
              {weightEntries.length > 0 ? (
                <View style={styles.timelineList}>
                  {[...weightEntries]
                    .sort((a, b) => b.date.localeCompare(a.date))
                    .slice(0, 6)
                    .map((row) => (
                      <View key={row.id} style={styles.timelineRow}>
                        <Text style={styles.timelineDate}>{row.date}</Text>
                        <Text style={styles.timelineKg}>{row.weightKg.toFixed(1)} kg</Text>
                      </View>
                    ))}
                </View>
              ) : null}
            </>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#f6f8f7',
  },
  container: {
    padding: 16,
    paddingBottom: 30,
    gap: 14,
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
    color: '#121714',
  },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 14,
    gap: 10,
  },
  section: {
    fontSize: 14,
    fontWeight: '700',
    color: '#43514b',
  },
  metaText: {
    fontSize: 12,
    color: '#6d7471',
  },
  helpText: {
    fontSize: 11,
    color: '#8a9490',
    fontStyle: 'italic',
  },
  input: {
    borderWidth: 1,
    borderColor: '#d7ddda',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: '#fbfcfb',
    fontSize: 14,
  },
  row: {
    flexDirection: 'row',
    gap: 8,
    flexWrap: 'wrap',
  },
  halfInput: {
    flex: 1,
    minWidth: 120,
  },
  subLabel: {
    fontSize: 12,
    color: '#6d7471',
    fontWeight: '600',
    marginTop: 4,
  },
  goalChip: {
    borderWidth: 1,
    borderColor: '#d7ddda',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  goalChipActive: {
    borderColor: '#2f7d59',
    backgroundColor: '#e6f0eb',
  },
  goalChipText: {
    fontSize: 12,
    color: '#43514b',
  },
  goalChipTextActive: {
    color: '#2f7d59',
    fontWeight: '700',
  },
  planCard: {
    flex: 1,
    minWidth: 150,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#d7ddda',
    padding: 10,
  },
  planCardActive: {
    borderColor: '#2f7d59',
    backgroundColor: '#f0f7f3',
  },
  planTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1b2d24',
  },
  planSub: {
    fontSize: 11,
    color: '#6d7471',
    marginTop: 4,
  },
  primaryButton: {
    borderRadius: 10,
    backgroundColor: '#2f7d59',
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 4,
  },
  primaryButtonText: {
    color: '#ffffff',
    fontWeight: '700',
    fontSize: 14,
  },
  secondaryButton: {
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#d7ddda',
    paddingVertical: 10,
    alignItems: 'center',
  },
  secondaryButtonText: {
    color: '#43514b',
    fontSize: 13,
    fontWeight: '600',
  },
  disabledButton: {
    opacity: 0.5,
  },
  weightInputRow: {
    flexDirection: 'row',
    gap: 8,
    flexWrap: 'wrap',
  },
  weightField: {
    flex: 2,
    minWidth: 120,
  },
  dateField: {
    flex: 1,
    minWidth: 110,
  },
  chartWrap: {
    marginTop: 10,
    alignItems: 'center',
  },
  timelineEmpty: {
    marginTop: 10,
    fontSize: 12,
    color: '#8a9490',
    fontStyle: 'italic',
    textAlign: 'center',
  },
  timelineList: {
    marginTop: 10,
    gap: 6,
  },
  timelineRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: '#f3f7f5',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  timelineDate: {
    fontSize: 13,
    color: '#43514b',
    fontWeight: '600',
  },
  timelineKg: {
    fontSize: 13,
    fontWeight: '700',
    color: '#2f7d59',
  },
});
