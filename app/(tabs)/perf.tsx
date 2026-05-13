import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { GymTheme } from '@/constants/gymTheme';
import { useToast } from '@/context/ToastContext';
import { useGymUser } from '@/hooks/useGymUser';
import { friendlyFirebaseMessage } from '@/lib/firebaseErrors';
import { defaultTargets, Meal, mealDatabase } from '@/lib/gym';
import { repoGetProfile } from '@/lib/gymRepository';
import {
  type FoodSearchHit,
  scalePer100ToMeal,
  searchOpenFoodFacts,
} from '@/lib/openFoodFacts';

const C = {
  bg: GymTheme.canvas,
  surface: GymTheme.surface,
  text: GymTheme.text,
  muted: GymTheme.muted,
  subtle: GymTheme.subtle,
  border: GymTheme.border,
  accent: GymTheme.primary,
  accentSoft: GymTheme.primarySoft,
  peach: '#d18b54',
  rose: '#c65f6b',
};

type TabKey = 'presets' | 'foods' | 'custom';

type LoggedEntry = { id: string; meal: Meal };

function generateId() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
}

export default function PerfScreen() {
  const toast = useToast();
  const { ready, backend, isCloud } = useGymUser();

  const [loadingTargets, setLoadingTargets] = useState(true);
  const [targets, setTargets] = useState(defaultTargets);

  const [loggedEntries, setLoggedEntries] = useState<LoggedEntry[]>([]);

  const [tab, setTab] = useState<TabKey>('foods');

  const [foodQuery, setFoodQuery] = useState('');
  const [foodLoading, setFoodLoading] = useState(false);
  const [foodHits, setFoodHits] = useState<FoodSearchHit[]>([]);
  const [foodError, setFoodError] = useState<string | null>(null);
  const [selectedHit, setSelectedHit] = useState<FoodSearchHit | null>(null);
  const [portionGrams, setPortionGrams] = useState('100');

  const [customName, setCustomName] = useState('');
  const [customCal, setCustomCal] = useState('');
  const [customP, setCustomP] = useState('');
  const [customC, setCustomC] = useState('');
  const [customF, setCustomF] = useState('');

  useEffect(() => {
    if (!ready || !backend) {
      return;
    }
    setLoadingTargets(true);
    void (async () => {
      try {
        const profile = await repoGetProfile(backend);
        setTargets(profile?.targets ?? defaultTargets);
      } catch (e) {
        setTargets(defaultTargets);
        toast.show(friendlyFirebaseMessage(e, 'Could not load nutrition targets.'), 'error');
      } finally {
        setLoadingTargets(false);
      }
    })();
  }, [ready, backend, toast]);

  useEffect(() => {
    if (tab !== 'foods') {
      return;
    }
    const q = foodQuery.trim();
    if (q.length < 2) {
      setFoodHits([]);
      setFoodError(null);
      setFoodLoading(false);
      setSelectedHit(null);
      return;
    }

    const id = setTimeout(() => {
      void (async () => {
        setFoodLoading(true);
        try {
          const hits = await searchOpenFoodFacts(q);
          setFoodHits(hits);
          setFoodError(null);
          setSelectedHit(null);
          setPortionGrams('100');
        } catch (e: unknown) {
          setFoodHits([]);
          setFoodError(friendlyFirebaseMessage(e, 'Search failed — check your connection.'));
          setSelectedHit(null);
        } finally {
          setFoodLoading(false);
        }
      })();
    }, 450);

    return () => clearTimeout(id);
  }, [foodQuery, tab]);

  const totals = useMemo(
    () =>
      loggedEntries.reduce(
        (acc, { meal }) => ({
          calories: acc.calories + meal.calories,
          protein: acc.protein + meal.protein,
          carbs: acc.carbs + meal.carbs,
          fats: acc.fats + meal.fats,
        }),
        { calories: 0, protein: 0, carbs: 0, fats: 0 }
      ),
    [loggedEntries]
  );

  const caloriePct = targets.calories ? Math.min((totals.calories / targets.calories) * 100, 100) : 0;

  const macroPct = useCallback(
    (value: number, target: number) => (!target ? 0 : Math.min((value / target) * 100, 100)),
    []
  );

  const addEntry = useCallback((meal: Meal) => {
    setLoggedEntries((prev) => [...prev, { id: generateId(), meal }]);
  }, []);

  const removeEntry = useCallback((id: string) => {
    setLoggedEntries((prev) => prev.filter((e) => e.id !== id));
  }, []);

  const clearDay = useCallback(() => {
    Alert.alert('Clear today?', 'Remove all logged meals from this list.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Clear', style: 'destructive', onPress: () => setLoggedEntries([]) },
    ]);
  }, []);

  const addPreset = useCallback(
    (meal: Meal) => {
      addEntry({ ...meal, source: 'preset' });
    },
    [addEntry]
  );

  const previewScaled = useMemo(() => {
    if (!selectedHit) {
      return null;
    }
    const g = Number(portionGrams.replace(',', '.'));
    if (!Number.isFinite(g) || g <= 0) {
      return null;
    }
    const label = selectedHit.brand
      ? `${selectedHit.name} (${selectedHit.brand})`
      : selectedHit.name;
    return scalePer100ToMeal(label, selectedHit.per100, g);
  }, [selectedHit, portionGrams]);

  const addFromOpenFoodFacts = useCallback(() => {
    if (!previewScaled) {
      toast.show('Enter a valid portion in grams (for example 100 or 150).', 'error');
      return;
    }
    addEntry(previewScaled);
    setSelectedHit(null);
    setFoodQuery('');
    setFoodHits([]);
    toast.show('Added to today’s log.', 'success');
  }, [previewScaled, addEntry, toast]);

  const addCustomMeal = useCallback(() => {
    const name = customName.trim();
    const cal = Number(customCal.replace(',', '.'));
    const p = Number(customP.replace(',', '.'));
    const c = Number(customC.replace(',', '.'));
    const f = Number(customF.replace(',', '.'));
    if (!name) {
      toast.show('Add a short meal name so you can recognize it later.', 'error');
      return;
    }
    if (!Number.isFinite(cal) || cal < 0 || cal > 20000) {
      toast.show('Calories should be between 0 and 20,000 for one portion.', 'error');
      return;
    }
    if (![p, c, f].every((x) => Number.isFinite(x) && x >= 0 && x <= 2000)) {
      toast.show('Macros should be in grams, between 0 and 2000 each.', 'error');
      return;
    }
    addEntry({
      name,
      calories: Math.round(cal),
      protein: Math.round(p * 10) / 10,
      carbs: Math.round(c * 10) / 10,
      fats: Math.round(f * 10) / 10,
      source: 'custom',
    });
    setCustomName('');
    setCustomCal('');
    setCustomP('');
    setCustomC('');
    setCustomF('');
    toast.show('Custom meal added.', 'success');
  }, [customName, customCal, customP, customC, customF, addEntry, toast]);

  const hasTargets = targets.calories > 0;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <View style={styles.header}>
          <Text style={styles.eyebrow}>Fuel</Text>
          <Text style={styles.title}>Nutrition</Text>
          <Text style={styles.subtitle}>
            Log meals from quick presets, Open Food Facts (worldwide products), or your own macros.
          </Text>
        </View>

        {!isCloud && ready ? (
          <View style={styles.cloudHint}>
            <Text style={styles.cloudHintText}>
              Targets follow your Member profile on this device until cloud sync is enabled.
            </Text>
          </View>
        ) : null}

        {!hasTargets && !loadingTargets ? (
          <View style={styles.banner}>
            <Text style={styles.bannerText}>
              Set your weight and goal on the Member tab so daily calorie and macro targets appear here. The app still
              works: you can log food without targets.
            </Text>
          </View>
        ) : null}

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Today</Text>
          {loadingTargets ? (
            <ActivityIndicator color={C.accent} style={{ marginVertical: 12 }} />
          ) : (
            <>
              <View style={styles.calorieHero}>
                <Text style={styles.calorieBig}>{totals.calories}</Text>
                <Text style={styles.calorieSlash}>
                  / {hasTargets ? targets.calories : '—'} kcal
                </Text>
              </View>
              <View style={styles.track}>
                <View style={[styles.trackFill, { width: `${caloriePct}%` }]} />
              </View>
              <Text style={styles.remaining}>
                {hasTargets
                  ? `${Math.max(0, targets.calories - totals.calories)} kcal left · ${loggedEntries.length} item(s)`
                  : `${loggedEntries.length} item(s) logged`}
              </Text>

              <View style={styles.macroRow}>
                <View style={styles.macroCell}>
                  <Text style={styles.macroLabel}>Protein</Text>
                  <Text style={styles.macroVal}>
                    {Math.round(totals.protein * 10) / 10}
                    {hasTargets ? ` / ${targets.protein} g` : ' g'}
                  </Text>
                  <View style={styles.track}>
                    <View
                      style={[styles.trackFill, { width: `${macroPct(totals.protein, targets.protein)}%` }]}
                    />
                  </View>
                </View>
                <View style={styles.macroCell}>
                  <Text style={styles.macroLabel}>Carbs</Text>
                  <Text style={styles.macroVal}>
                    {Math.round(totals.carbs * 10) / 10}
                    {hasTargets ? ` / ${targets.carbs} g` : ' g'}
                  </Text>
                  <View style={styles.track}>
                    <View
                      style={[
                        styles.trackFillPeach,
                        { width: `${macroPct(totals.carbs, targets.carbs)}%` },
                      ]}
                    />
                  </View>
                </View>
                <View style={styles.macroCell}>
                  <Text style={styles.macroLabel}>Fats</Text>
                  <Text style={styles.macroVal}>
                    {Math.round(totals.fats * 10) / 10}
                    {hasTargets ? ` / ${targets.fats} g` : ' g'}
                  </Text>
                  <View style={styles.track}>
                    <View
                      style={[
                        styles.trackFillRose,
                        { width: `${macroPct(totals.fats, targets.fats)}%` },
                      ]}
                    />
                  </View>
                </View>
              </View>
            </>
          )}
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Add food</Text>
          <View style={styles.tabs}>
            {(
              [
                ['presets', 'Presets'],
                ['foods', 'Food search'],
                ['custom', 'Custom meal'],
              ] as const
            ).map(([key, label]) => (
              <Pressable
                key={key}
                onPress={() => setTab(key)}
                style={[styles.tab, tab === key && styles.tabActive]}>
                <Text style={[styles.tabText, tab === key && styles.tabTextActive]}>{label}</Text>
              </Pressable>
            ))}
          </View>

          {tab === 'presets' ? (
            <View style={styles.presetGrid}>
              {mealDatabase.map((meal) => (
                <Pressable key={meal.name} onPress={() => addPreset(meal)} style={styles.presetChip}>
                  <Text style={styles.presetName} numberOfLines={2}>
                    {meal.name}
                  </Text>
                  <Text style={styles.presetMeta}>{meal.calories} kcal</Text>
                </Pressable>
              ))}
            </View>
          ) : null}

          {tab === 'foods' ? (
            <View style={styles.foodSection}>
              <Text style={styles.fieldHelp}>
                Powered by Open Food Facts — search packaged foods; nutrition is scaled from typical per-100 g values.
              </Text>
              <TextInput
                style={styles.input}
                placeholder="Search (e.g. greek yogurt, oats, bread)"
                placeholderTextColor={C.subtle}
                value={foodQuery}
                onChangeText={setFoodQuery}
                autoCorrect={false}
              />
              {foodLoading ? (
                <ActivityIndicator style={{ marginVertical: 10 }} color={C.accent} />
              ) : null}
              {foodError ? <Text style={styles.errorText}>{foodError}</Text> : null}
              {foodQuery.trim().length > 0 && foodQuery.trim().length < 2 ? (
                <Text style={styles.hint}>Type at least 2 characters to search.</Text>
              ) : null}

              {foodHits.map((hit) => {
                const active = selectedHit?.code === hit.code;
                return (
                  <Pressable
                    key={hit.code}
                    onPress={() => {
                      setSelectedHit(hit);
                      setPortionGrams('100');
                    }}
                    style={[styles.hitRow, active && styles.hitRowActive]}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.hitName}>{hit.name}</Text>
                      {hit.brand ? <Text style={styles.hitBrand}>{hit.brand}</Text> : null}
                      <Text style={styles.hitPer}>
                        Per 100 g: {Math.round(hit.per100.calories)} kcal · P {hit.per100.protein} · C{' '}
                        {hit.per100.carbs} · F {hit.per100.fats}
                      </Text>
                    </View>
                    <Text style={styles.hitChevron}>{active ? '▼' : '＋'}</Text>
                  </Pressable>
                );
              })}

              {selectedHit ? (
                <View style={styles.portionCard}>
                  <Text style={styles.portionTitle}>Portion size</Text>
                  <View style={styles.portionRow}>
                    <TextInput
                      style={[styles.input, styles.portionInput]}
                      keyboardType="decimal-pad"
                      value={portionGrams}
                      onChangeText={setPortionGrams}
                    />
                    <Text style={styles.gramsLabel}>grams</Text>
                  </View>
                  {previewScaled ? (
                    <>
                      <Text style={styles.previewLabel}>Logged as:</Text>
                      <Text style={styles.previewName}>{previewScaled.name}</Text>
                      <Text style={styles.previewMacros}>
                        {previewScaled.calories} kcal · P {previewScaled.protein} · C {previewScaled.carbs} · F{' '}
                        {previewScaled.fats}
                      </Text>
                      <Pressable style={styles.addFoodBtn} onPress={addFromOpenFoodFacts}>
                        <Text style={styles.addFoodBtnText}>Add to log</Text>
                      </Pressable>
                    </>
                  ) : (
                    <Text style={styles.hint}>Enter grams (e.g. 150) to preview.</Text>
                  )}
                </View>
              ) : null}

              <Text style={styles.attribution}>
                Open Food Facts is a collaborative database. Brand packaging may vary — verify labels when precision
                matters.
              </Text>
            </View>
          ) : null}

          {tab === 'custom' ? (
            <View style={styles.customSection}>
              <Text style={styles.fieldHelp}>
                Enter one portion manually — useful for dining hall plates, takeout, or recipes.
              </Text>
              <TextInput
                style={styles.input}
                placeholder="Meal name"
                placeholderTextColor={C.subtle}
                value={customName}
                onChangeText={setCustomName}
              />
              <Text style={styles.fieldLabel}>Calories (kcal)</Text>
              <TextInput
                style={styles.input}
                keyboardType="decimal-pad"
                placeholder="e.g. 520"
                placeholderTextColor={C.subtle}
                value={customCal}
                onChangeText={setCustomCal}
              />
              <View style={styles.macroInputs}>
                <View style={styles.macroInputWrap}>
                  <Text style={styles.fieldLabel}>Protein (g)</Text>
                  <TextInput
                    style={styles.input}
                    keyboardType="decimal-pad"
                    placeholder="0"
                    placeholderTextColor={C.subtle}
                    value={customP}
                    onChangeText={setCustomP}
                  />
                </View>
                <View style={styles.macroInputWrap}>
                  <Text style={styles.fieldLabel}>Carbs (g)</Text>
                  <TextInput
                    style={styles.input}
                    keyboardType="decimal-pad"
                    placeholder="0"
                    placeholderTextColor={C.subtle}
                    value={customC}
                    onChangeText={setCustomC}
                  />
                </View>
                <View style={styles.macroInputWrap}>
                  <Text style={styles.fieldLabel}>Fats (g)</Text>
                  <TextInput
                    style={styles.input}
                    keyboardType="decimal-pad"
                    placeholder="0"
                    placeholderTextColor={C.subtle}
                    value={customF}
                    onChangeText={setCustomF}
                  />
                </View>
              </View>
              <Pressable style={styles.addFoodBtn} onPress={addCustomMeal}>
                <Text style={styles.addFoodBtnText}>Add custom meal</Text>
              </Pressable>
            </View>
          ) : null}
        </View>

        <View style={styles.card}>
          <View style={styles.logHeader}>
            <Text style={styles.cardTitle}>Today&apos;s log</Text>
            {loggedEntries.length > 0 ? (
              <Pressable onPress={clearDay} hitSlop={8}>
                <Text style={styles.clearLink}>Clear</Text>
              </Pressable>
            ) : null}
          </View>
          {loggedEntries.length === 0 ? (
            <Text style={styles.emptyLog}>Nothing logged yet — add food above.</Text>
          ) : (
            loggedEntries.map(({ id, meal }) => (
              <View key={id} style={styles.logRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.logName}>{meal.name}</Text>
                  <Text style={styles.logDetail}>
                    {meal.calories} kcal · P {meal.protein} · C {meal.carbs} · F {meal.fats}
                    {meal.portionGrams ? ` · ${meal.portionGrams} g` : ''}
                  </Text>
                  {meal.source ? (
                    <Text style={styles.logSource}>
                      {meal.source === 'openfoodfacts'
                        ? 'Open Food Facts'
                        : meal.source === 'preset'
                          ? 'Preset'
                          : 'Custom'}
                    </Text>
                  ) : null}
                </View>
                <Pressable onPress={() => removeEntry(id)} hitSlop={10} style={styles.removeBtn}>
                  <Text style={styles.removeBtnText}>✕</Text>
                </Pressable>
              </View>
            ))
          )}
        </View>
      </ScrollView>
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
    paddingBottom: 36,
    gap: 14,
  },
  header: {
    gap: 6,
  },
  eyebrow: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.1,
    color: C.accent,
    textTransform: 'uppercase',
  },
  cloudHint: {
    backgroundColor: GymTheme.primarySoft,
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: GymTheme.border,
  },
  cloudHintText: {
    fontSize: 12,
    lineHeight: 17,
    color: GymTheme.textSecondary,
  },
  title: {
    fontSize: 26,
    fontWeight: '700',
    color: C.text,
  },
  subtitle: {
    fontSize: 13,
    color: C.muted,
    lineHeight: 19,
  },
  banner: {
    backgroundColor: '#fff8e6',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: '#f0e0b4',
  },
  bannerText: {
    fontSize: 12,
    color: '#6b5a2a',
    lineHeight: 17,
  },
  card: {
    backgroundColor: C.surface,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: C.border,
    gap: 10,
  },
  cardTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: C.accent,
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
  calorieHero: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
    flexWrap: 'wrap',
  },
  calorieBig: {
    fontSize: 36,
    fontWeight: '700',
    color: C.text,
    fontVariant: ['tabular-nums'],
  },
  calorieSlash: {
    fontSize: 16,
    color: C.muted,
    fontWeight: '600',
  },
  track: {
    height: 8,
    borderRadius: 99,
    backgroundColor: '#ebefed',
    overflow: 'hidden',
  },
  trackFill: {
    height: '100%',
    backgroundColor: C.accent,
    borderRadius: 99,
  },
  trackFillPeach: {
    height: '100%',
    backgroundColor: C.peach,
    borderRadius: 99,
  },
  trackFillRose: {
    height: '100%',
    backgroundColor: C.rose,
    borderRadius: 99,
  },
  remaining: {
    fontSize: 12,
    color: C.subtle,
  },
  macroRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 8,
    flexWrap: 'wrap',
  },
  macroCell: {
    flex: 1,
    minWidth: 92,
    gap: 4,
  },
  macroLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: C.subtle,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  macroVal: {
    fontSize: 14,
    fontWeight: '700',
    color: C.text,
    fontVariant: ['tabular-nums'],
  },
  tabs: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 4,
  },
  tab: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: C.bg,
    borderWidth: 1,
    borderColor: C.border,
    alignItems: 'center',
  },
  tabActive: {
    backgroundColor: C.accentSoft,
    borderColor: C.accent,
  },
  tabText: {
    fontSize: 12,
    fontWeight: '600',
    color: C.muted,
  },
  tabTextActive: {
    color: C.accent,
    fontWeight: '700',
  },
  presetGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 6,
  },
  presetChip: {
    width: '48%',
    flexGrow: 1,
    minWidth: 140,
    backgroundColor: C.bg,
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: C.border,
  },
  presetName: {
    fontSize: 13,
    fontWeight: '600',
    color: C.text,
  },
  presetMeta: {
    marginTop: 6,
    fontSize: 12,
    fontWeight: '700',
    color: C.accent,
  },
  foodSection: {
    gap: 8,
    marginTop: 4,
  },
  fieldHelp: {
    fontSize: 11,
    color: C.subtle,
    lineHeight: 16,
    marginBottom: 4,
  },
  input: {
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    backgroundColor: C.bg,
    color: C.text,
  },
  errorText: {
    color: '#be3f4f',
    fontSize: 13,
  },
  hint: {
    fontSize: 12,
    color: C.subtle,
    fontStyle: 'italic',
  },
  hitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.bg,
    marginTop: 6,
    gap: 8,
  },
  hitRowActive: {
    borderColor: C.accent,
    backgroundColor: C.accentSoft,
  },
  hitName: {
    fontSize: 14,
    fontWeight: '600',
    color: C.text,
  },
  hitBrand: {
    fontSize: 11,
    color: C.muted,
    marginTop: 2,
  },
  hitPer: {
    fontSize: 11,
    color: C.subtle,
    marginTop: 4,
  },
  hitChevron: {
    fontSize: 14,
    color: C.accent,
    fontWeight: '700',
  },
  portionCard: {
    marginTop: 12,
    padding: 14,
    borderRadius: 14,
    backgroundColor: '#fafcfb',
    borderWidth: 1,
    borderColor: C.border,
    gap: 8,
  },
  portionTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: C.text,
  },
  portionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  portionInput: {
    flex: 1,
    maxWidth: 120,
  },
  gramsLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: C.muted,
  },
  previewLabel: {
    fontSize: 11,
    color: C.subtle,
    marginTop: 4,
  },
  previewName: {
    fontSize: 13,
    fontWeight: '600',
    color: C.text,
  },
  previewMacros: {
    fontSize: 13,
    fontWeight: '700',
    color: C.accent,
    fontVariant: ['tabular-nums'],
  },
  addFoodBtn: {
    marginTop: 8,
    backgroundColor: C.accent,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
  },
  addFoodBtnText: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '700',
  },
  attribution: {
    fontSize: 10,
    color: C.subtle,
    lineHeight: 14,
    marginTop: 8,
  },
  customSection: {
    gap: 8,
    marginTop: 4,
  },
  fieldLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: C.muted,
    marginTop: 4,
  },
  macroInputs: {
    flexDirection: 'row',
    gap: 8,
    flexWrap: 'wrap',
  },
  macroInputWrap: {
    flex: 1,
    minWidth: 96,
  },
  logHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  clearLink: {
    fontSize: 13,
    fontWeight: '700',
    color: '#be3f4f',
  },
  emptyLog: {
    fontSize: 13,
    color: C.subtle,
    fontStyle: 'italic',
    marginTop: 4,
  },
  logRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f3f1',
  },
  logName: {
    fontSize: 14,
    fontWeight: '600',
    color: C.text,
  },
  logDetail: {
    fontSize: 12,
    color: C.muted,
    marginTop: 4,
    fontVariant: ['tabular-nums'],
  },
  logSource: {
    fontSize: 10,
    color: C.subtle,
    marginTop: 4,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  removeBtn: {
    padding: 4,
  },
  removeBtnText: {
    fontSize: 16,
    color: '#be3f4f',
    fontWeight: '600',
  },
});
