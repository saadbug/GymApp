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
import Svg, { Circle, Line, Polyline, Text as SvgText } from 'react-native-svg';

import { GymTheme } from '@/constants/gymTheme';
import { useToast } from '@/context/ToastContext';
import { useGymUser } from '@/hooks/useGymUser';
import { friendlyFirebaseMessage } from '@/lib/firebaseErrors';
import { calculateTargets, defaultProfile, Goal, UserProfile, WeightProgressEntry } from '@/lib/gym';
import {
  repoAddWeight,
  repoGetProfile,
  repoListWeights,
  repoSaveProfile,
} from '@/lib/gymRepository';

const goalOptions: { value: Goal; label: string; hint: string }[] = [
  { value: 'bulk', label: 'Bulk', hint: 'Surplus calories' },
  { value: 'maintain', label: 'Maintain', hint: 'Steady weight' },
  { value: 'cut', label: 'Cut', hint: 'Deficit' },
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
      <Text style={styles.timelineEmpty}>Log a weigh-in to see your trend line.</Text>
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
              stroke="#e2ebe6"
              strokeWidth={1}
            />
          );
        })}
        {points.length > 1 ? (
          <Polyline points={poly} fill="none" stroke={GymTheme.primaryBright} strokeWidth={2.5} />
        ) : null}
        {points.map((p, index) => (
          <Circle
            key={`${p.date}-${index}`}
            cx={p.x}
            cy={p.y}
            r={6}
            fill={GymTheme.primary}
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
            fill={GymTheme.muted}
            textAnchor="middle">
            {formatShortDate(p.date)}
          </SvgText>
        ))}
      </Svg>
    </View>
  );
}

export default function MemberScreen() {
  const toast = useToast();
  const { ready, backend, isCloud, tryCloudSignIn, signOutCloud } = useGymUser();

  const [loadingProfile, setLoadingProfile] = useState(true);
  const [saving, setSaving] = useState(false);
  const [cloudBusy, setCloudBusy] = useState(false);

  const [profile, setProfile] = useState<UserProfile>(defaultProfile);
  const [weightEntries, setWeightEntries] = useState<WeightProgressEntry[]>([]);
  const [loadingWeights, setLoadingWeights] = useState(false);
  const [progressWeightInput, setProgressWeightInput] = useState('');
  const [progressDate, setProgressDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [savingProgress, setSavingProgress] = useState(false);
  const [formHint, setFormHint] = useState<string | null>(null);

  useEffect(() => {
    if (!ready || !backend) {
      return;
    }
    setLoadingProfile(true);
    void (async () => {
      try {
        const saved = await repoGetProfile(backend);
        if (saved) {
          setProfile(saved);
        } else {
          setProfile({ ...defaultProfile, memberSince: new Date().toISOString().slice(0, 10) });
        }
      } catch (e) {
        toast.show(friendlyFirebaseMessage(e, 'Could not load your profile.'), 'error');
      } finally {
        setLoadingProfile(false);
      }
    })();
  }, [ready, backend]);

  const refreshWeightTimeline = useCallback(async () => {
    if (!ready || !backend) {
      setWeightEntries([]);
      return;
    }
    setLoadingWeights(true);
    try {
      const rows = await repoListWeights(backend);
      setWeightEntries(rows);
    } catch (e) {
      setWeightEntries([]);
      toast.show(friendlyFirebaseMessage(e, 'Could not load weight history.'), 'error');
    } finally {
      setLoadingWeights(false);
    }
  }, [ready, backend, toast]);

  useEffect(() => {
    void refreshWeightTimeline();
  }, [refreshWeightTimeline]);

  const canCalculate = useMemo(() => profile.weight > 0 && profile.height > 0, [profile]);

  const handleSaveProfile = async () => {
    setFormHint(null);
    if (!ready || !backend) {
      toast.show('Starting up — try again in a second.', 'info');
      return;
    }
    if (!canCalculate) {
      setFormHint('Enter height (cm) and weight (kg) so we can estimate nutrition targets.');
      return;
    }
    if (profile.height < 100 || profile.height > 250) {
      setFormHint('Height should be roughly between 100 and 250 cm.');
      return;
    }
    if (profile.weight < 30 || profile.weight > 250) {
      setFormHint('Weight should be roughly between 30 and 250 kg.');
      return;
    }

    const updated: UserProfile = {
      ...profile,
      targets: calculateTargets(profile.weight, profile.height, profile.goal),
    };

    setSaving(true);
    try {
      await repoSaveProfile(backend, updated);
      setProfile(updated);
      toast.show(
        isCloud ? 'Profile saved to the cloud.' : 'Profile saved on this device.',
        'success'
      );
    } catch (e) {
      toast.show(friendlyFirebaseMessage(e, 'Could not save your profile.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleConnectCloud = async () => {
    setCloudBusy(true);
    const res = await tryCloudSignIn();
    setCloudBusy(false);
    if (res.ok) {
      toast.show('Cloud connected — profile will sync to Firebase.', 'success');
      return;
    }
    toast.show(res.message, 'error');
  };

  const handleSignOutCloud = () => {
    Alert.alert('Sign out of cloud?', 'You will keep using a device-only profile until you connect again.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign out',
        style: 'destructive',
        onPress: () => {
          void (async () => {
            try {
              await signOutCloud();
              toast.show('Signed out of cloud.', 'info');
            } catch (e) {
              toast.show(friendlyFirebaseMessage(e, 'Could not sign out.'), 'error');
            }
          })();
        },
      },
    ]);
  };

  const handleSaveWeightProgress = async () => {
    if (!ready || !backend) {
      toast.show('Starting up — try again in a second.', 'info');
      return;
    }
    const w = Number(progressWeightInput.replace(',', '.'));
    if (!progressDate || !/^\d{4}-\d{2}-\d{2}$/.test(progressDate)) {
      toast.show('Use a valid date in YYYY-MM-DD format.', 'error');
      return;
    }
    const d = new Date(`${progressDate}T12:00:00`);
    if (Number.isNaN(d.getTime())) {
      toast.show('That date does not look valid.', 'error');
      return;
    }
    if (!Number.isFinite(w) || w <= 0 || w > 400) {
      toast.show('Enter a realistic weight in kilograms.', 'error');
      return;
    }

    setSavingProgress(true);
    try {
      await repoAddWeight(backend, w, progressDate);
      setProgressWeightInput('');
      await refreshWeightTimeline();
      toast.show('Weigh-in saved.', 'success');
    } catch (e) {
      toast.show(friendlyFirebaseMessage(e, 'Could not save weigh-in.'), 'error');
    } finally {
      setSavingProgress(false);
    }
  };

  if (!ready || !backend) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
        <View style={styles.bootWrap}>
          <ActivityIndicator size="large" color={GymTheme.primary} />
          <Text style={styles.bootText}>Preparing your member space…</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <ScrollView
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag">
        <View style={styles.screenHeader}>
          <Text style={styles.eyebrow}>Account & goals</Text>
          <Text style={styles.title}>Member</Text>
          <Text style={styles.lead}>
            Set your details once. Targets update instantly and respect your goal (bulk, maintain, or cut).
          </Text>
        </View>

        <View
          style={[styles.modeCard, isCloud ? styles.modeCardCloud : styles.modeCardLocal]}
          accessibilityRole="summary">
          <View style={styles.modeRow}>
            <View style={styles.modeBadge}>
              <View style={[styles.modeDot, isCloud && styles.modeDotOn]} />
              <Text style={styles.modeBadgeText}>{isCloud ? 'Cloud sync' : 'Device only'}</Text>
            </View>
          </View>
          <Text style={styles.modeBody}>
            {isCloud
              ? 'Signed in anonymously — profile and weigh-ins sync to Firebase when rules allow.'
              : 'Data stays on this phone (encrypted storage). Perfect for demos when cloud sign-in is disabled.'}
          </Text>
          {!isCloud ? (
            <Pressable
              disabled={cloudBusy}
              onPress={handleConnectCloud}
              style={[styles.outlineBtn, cloudBusy && styles.btnDisabled]}
              accessibilityRole="button"
              accessibilityLabel="Try connecting to cloud sync">
              <Text style={styles.outlineBtnText}>{cloudBusy ? 'Connecting…' : 'Try cloud sync'}</Text>
            </Pressable>
          ) : (
            <Pressable onPress={handleSignOutCloud} style={styles.ghostBtn}>
              <Text style={styles.ghostBtnText}>Sign out of cloud</Text>
            </Pressable>
          )}
        </View>

        <View style={styles.card}>
          <Text style={styles.section}>Your details</Text>
          {loadingProfile ? (
            <ActivityIndicator style={{ marginVertical: 12 }} color={GymTheme.primary} />
          ) : null}

          <Text style={styles.fieldLabel}>Full name</Text>
          <TextInput
            style={styles.input}
            placeholder="e.g. Alex Khan"
            placeholderTextColor={GymTheme.subtle}
            value={profile.fullName}
            onChangeText={(value) => setProfile((prev) => ({ ...prev, fullName: value }))}
            accessibilityLabel="Full name"
          />

          <Text style={styles.fieldLabel}>Student ID</Text>
          <TextInput
            style={styles.input}
            placeholder="Campus ID"
            placeholderTextColor={GymTheme.subtle}
            value={profile.studentId}
            onChangeText={(value) => setProfile((prev) => ({ ...prev, studentId: value }))}
            accessibilityLabel="Student ID"
          />

          <View style={styles.row}>
            <View style={styles.half}>
              <Text style={styles.fieldLabel}>Weight (kg)</Text>
              <TextInput
                style={styles.input}
                keyboardType="decimal-pad"
                placeholder="72.5"
                placeholderTextColor={GymTheme.subtle}
                value={profile.weight ? String(profile.weight) : ''}
                onChangeText={(value) =>
                  setProfile((prev) => ({ ...prev, weight: Number(value.replace(',', '.')) || 0 }))
                }
                accessibilityLabel="Body weight in kilograms"
              />
            </View>
            <View style={styles.half}>
              <Text style={styles.fieldLabel}>Height (cm)</Text>
              <TextInput
                style={styles.input}
                keyboardType="decimal-pad"
                placeholder="175"
                placeholderTextColor={GymTheme.subtle}
                value={profile.height ? String(profile.height) : ''}
                onChangeText={(value) =>
                  setProfile((prev) => ({ ...prev, height: Number(value.replace(',', '.')) || 0 }))
                }
                accessibilityLabel="Height in centimeters"
              />
            </View>
          </View>

          <Text style={styles.fieldLabel}>Training goal</Text>
          <View style={styles.goalRow}>
            {goalOptions.map((opt) => {
              const active = profile.goal === opt.value;
              return (
                <Pressable
                  key={opt.value}
                  onPress={() => setProfile((prev) => ({ ...prev, goal: opt.value }))}
                  style={[styles.goalChip, active && styles.goalChipActive]}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: active }}>
                  <Text style={[styles.goalChipTitle, active && styles.goalChipTitleActive]}>{opt.label}</Text>
                  <Text style={[styles.goalChipHint, active && styles.goalChipHintActive]}>{opt.hint}</Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={styles.fieldLabel}>Membership</Text>
          <View style={styles.row}>
            <Pressable
              onPress={() => setProfile((prev) => ({ ...prev, membershipPlan: 'semester' }))}
              style={[
                styles.planCard,
                profile.membershipPlan === 'semester' && styles.planCardActive,
              ]}
              accessibilityRole="button">
              <Text style={styles.planTitle}>Semester</Text>
              <Text style={styles.planSub}>6 months · Rs. 8,000</Text>
            </Pressable>
            <Pressable
              onPress={() => setProfile((prev) => ({ ...prev, membershipPlan: 'monthly' }))}
              style={[styles.planCard, profile.membershipPlan === 'monthly' && styles.planCardActive]}
              accessibilityRole="button">
              <Text style={styles.planTitle}>Monthly</Text>
              <Text style={styles.planSub}>1 month · Rs. 2,000</Text>
            </Pressable>
          </View>

          {formHint ? <Text style={styles.inlineError}>{formHint}</Text> : null}

          <Pressable
            disabled={saving || loadingProfile}
            onPress={handleSaveProfile}
            style={[styles.primaryButton, (saving || loadingProfile) && styles.btnDisabled]}
            accessibilityRole="button">
            <Text style={styles.primaryButtonText}>{saving ? 'Saving…' : 'Save & calculate targets'}</Text>
          </Pressable>

          {profile.targets.calories > 0 ? (
            <View style={styles.targetsPreview}>
              <Text style={styles.targetsTitle}>Current targets</Text>
              <Text style={styles.targetsLine}>
                {profile.targets.calories} kcal · P {profile.targets.protein} g · C {profile.targets.carbs} g · F{' '}
                {profile.targets.fats} g
              </Text>
            </View>
          ) : null}
        </View>

        <View style={styles.card}>
          <Text style={styles.section}>Weight timeline</Text>
          <Text style={styles.helpText}>
            Track weigh-ins over time. Duplicate dates are allowed if your routine needs it — your instructor can
            discuss data hygiene.
          </Text>

          <View style={styles.weightInputRow}>
            <View style={styles.weightFieldWrap}>
              <Text style={styles.fieldLabel}>Weight (kg)</Text>
              <TextInput
                style={styles.input}
                keyboardType="decimal-pad"
                placeholder="72.4"
                placeholderTextColor={GymTheme.subtle}
                value={progressWeightInput}
                onChangeText={setProgressWeightInput}
              />
            </View>
            <View style={styles.dateFieldWrap}>
              <Text style={styles.fieldLabel}>Date</Text>
              <TextInput
                style={styles.input}
                placeholder="YYYY-MM-DD"
                placeholderTextColor={GymTheme.subtle}
                value={progressDate}
                onChangeText={setProgressDate}
              />
            </View>
          </View>

          <Pressable
            disabled={savingProgress}
            onPress={handleSaveWeightProgress}
            style={[styles.secondaryButton, savingProgress && styles.btnDisabled]}
            accessibilityRole="button">
            <Text style={styles.secondaryButtonText}>{savingProgress ? 'Saving…' : 'Log weigh-in'}</Text>
          </Pressable>

          {loadingWeights ? (
            <ActivityIndicator style={{ marginTop: 12 }} size="small" color={GymTheme.primary} />
          ) : (
            <>
              <WeightTimelineChart entries={weightEntries} />
              {weightEntries.length > 0 ? (
                <View style={styles.timelineList}>
                  {[...weightEntries]
                    .sort((a, b) => b.date.localeCompare(a.date))
                    .slice(0, 8)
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
    backgroundColor: GymTheme.canvas,
  },
  bootWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    padding: 24,
  },
  bootText: {
    fontSize: 14,
    color: GymTheme.muted,
    fontWeight: '600',
  },
  container: {
    padding: 18,
    paddingBottom: 40,
    gap: 16,
  },
  screenHeader: {
    gap: 6,
    marginBottom: 4,
  },
  eyebrow: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.2,
    color: GymTheme.primary,
    textTransform: 'uppercase',
  },
  title: {
    fontSize: 28,
    fontWeight: '800',
    color: GymTheme.text,
    letterSpacing: -0.5,
  },
  lead: {
    fontSize: 14,
    color: GymTheme.textSecondary,
    lineHeight: 21,
    marginTop: 2,
  },
  modeCard: {
    borderRadius: GymTheme.radiusLg,
    padding: 16,
    borderWidth: 1,
    gap: 10,
    ...GymTheme.shadow.card,
  },
  modeCardLocal: {
    backgroundColor: GymTheme.warningBg,
    borderColor: GymTheme.warningBorder,
  },
  modeCardCloud: {
    backgroundColor: GymTheme.primarySoft,
    borderColor: GymTheme.borderStrong,
  },
  modeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  modeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  modeDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: GymTheme.muted,
  },
  modeDotOn: {
    backgroundColor: GymTheme.primaryBright,
  },
  modeBadgeText: {
    fontSize: 13,
    fontWeight: '800',
    color: GymTheme.text,
  },
  modeBody: {
    fontSize: 13,
    lineHeight: 19,
    color: GymTheme.textSecondary,
  },
  outlineBtn: {
    marginTop: 4,
    borderRadius: GymTheme.radiusSm,
    borderWidth: 1.5,
    borderColor: GymTheme.primary,
    paddingVertical: 11,
    alignItems: 'center',
  },
  outlineBtnText: {
    color: GymTheme.primary,
    fontWeight: '700',
    fontSize: 14,
  },
  ghostBtn: {
    paddingVertical: 8,
    alignItems: 'center',
  },
  ghostBtnText: {
    color: GymTheme.danger,
    fontWeight: '600',
    fontSize: 13,
  },
  card: {
    backgroundColor: GymTheme.surface,
    borderRadius: GymTheme.radiusLg,
    padding: 16,
    gap: 8,
    borderWidth: 1,
    borderColor: GymTheme.border,
    ...GymTheme.shadow.card,
  },
  section: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.9,
    color: GymTheme.primary,
    textTransform: 'uppercase',
    marginBottom: 4,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: GymTheme.textSecondary,
    marginTop: 6,
  },
  input: {
    borderWidth: 1,
    borderColor: GymTheme.border,
    borderRadius: GymTheme.radiusSm,
    paddingHorizontal: 12,
    paddingVertical: 11,
    backgroundColor: GymTheme.surfaceMuted,
    fontSize: 15,
    color: GymTheme.text,
  },
  row: {
    flexDirection: 'row',
    gap: 10,
  },
  half: {
    flex: 1,
  },
  goalRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 4,
  },
  goalChip: {
    flexGrow: 1,
    minWidth: 96,
    borderRadius: GymTheme.radiusMd,
    borderWidth: 1,
    borderColor: GymTheme.border,
    paddingVertical: 10,
    paddingHorizontal: 10,
    backgroundColor: GymTheme.surfaceMuted,
  },
  goalChipActive: {
    borderColor: GymTheme.primary,
    backgroundColor: GymTheme.primarySoft,
  },
  goalChipTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: GymTheme.text,
  },
  goalChipTitleActive: {
    color: GymTheme.primary,
  },
  goalChipHint: {
    fontSize: 11,
    color: GymTheme.muted,
    marginTop: 2,
  },
  goalChipHintActive: {
    color: GymTheme.textSecondary,
  },
  planCard: {
    flex: 1,
    borderRadius: GymTheme.radiusMd,
    borderWidth: 1,
    borderColor: GymTheme.border,
    padding: 12,
    backgroundColor: GymTheme.surfaceMuted,
  },
  planCardActive: {
    borderColor: GymTheme.primary,
    backgroundColor: GymTheme.primarySoft,
  },
  planTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: GymTheme.text,
  },
  planSub: {
    fontSize: 12,
    color: GymTheme.muted,
    marginTop: 4,
  },
  inlineError: {
    fontSize: 13,
    color: GymTheme.danger,
    fontWeight: '600',
    marginTop: 4,
  },
  helpText: {
    fontSize: 12,
    color: GymTheme.muted,
    lineHeight: 17,
  },
  primaryButton: {
    borderRadius: GymTheme.radiusMd,
    backgroundColor: GymTheme.primary,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 8,
  },
  primaryButtonText: {
    color: '#ffffff',
    fontWeight: '800',
    fontSize: 15,
  },
  secondaryButton: {
    borderRadius: GymTheme.radiusMd,
    borderWidth: 1.5,
    borderColor: GymTheme.borderStrong,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 4,
  },
  secondaryButtonText: {
    color: GymTheme.primary,
    fontSize: 14,
    fontWeight: '700',
  },
  btnDisabled: {
    opacity: 0.45,
  },
  targetsPreview: {
    marginTop: 10,
    padding: 12,
    borderRadius: GymTheme.radiusSm,
    backgroundColor: GymTheme.surfaceMuted,
    borderWidth: 1,
    borderColor: GymTheme.border,
  },
  targetsTitle: {
    fontSize: 11,
    fontWeight: '800',
    color: GymTheme.muted,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  targetsLine: {
    marginTop: 6,
    fontSize: 14,
    fontWeight: '600',
    color: GymTheme.text,
  },
  weightInputRow: {
    flexDirection: 'row',
    gap: 10,
    flexWrap: 'wrap',
    marginTop: 6,
  },
  weightFieldWrap: {
    flex: 2,
    minWidth: 140,
  },
  dateFieldWrap: {
    flex: 1,
    minWidth: 120,
  },
  chartWrap: {
    marginTop: 10,
    alignItems: 'center',
  },
  timelineEmpty: {
    marginTop: 10,
    fontSize: 13,
    color: GymTheme.muted,
    textAlign: 'center',
    lineHeight: 18,
  },
  timelineList: {
    marginTop: 10,
    gap: 6,
  },
  timelineRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: GymTheme.surfaceMuted,
    borderRadius: GymTheme.radiusSm,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: GymTheme.border,
  },
  timelineDate: {
    fontSize: 14,
    color: GymTheme.text,
    fontWeight: '600',
  },
  timelineKg: {
    fontSize: 14,
    fontWeight: '800',
    color: GymTheme.primary,
  },
});
