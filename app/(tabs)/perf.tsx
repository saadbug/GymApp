import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { onAuthStateChanged } from 'firebase/auth';

import { auth } from '@/firebaseConfig';
import { defaultTargets, getUserProfile, Meal, mealDatabase } from '@/lib/gym';

export default function PerfScreen() {
  const [loadingTargets, setLoadingTargets] = useState(true);
  const [targets, setTargets] = useState(defaultTargets);
  const [searchQuery, setSearchQuery] = useState('');
  const [loggedMeals, setLoggedMeals] = useState<Meal[]>([]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        setTargets(defaultTargets);
        setLoadingTargets(false);
        return;
      }

      try {
        const profile = await getUserProfile(user.uid);
        setTargets(profile?.targets ?? defaultTargets);
      } finally {
        setLoadingTargets(false);
      }
    });

    return unsubscribe;
  }, []);

  const filteredMeals = useMemo(() => {
    if (!searchQuery.trim()) {
      return [];
    }

    return mealDatabase.filter((meal) =>
      meal.name.toLowerCase().includes(searchQuery.toLowerCase().trim())
    );
  }, [searchQuery]);

  const totals = useMemo(
    () =>
      loggedMeals.reduce(
        (acc, meal) => ({
          calories: acc.calories + meal.calories,
          protein: acc.protein + meal.protein,
          carbs: acc.carbs + meal.carbs,
          fats: acc.fats + meal.fats,
        }),
        { calories: 0, protein: 0, carbs: 0, fats: 0 }
      ),
    [loggedMeals]
  );

  const caloriePercentage = targets.calories
    ? Math.min((totals.calories / targets.calories) * 100, 100)
    : 0;

  const addMeal = (meal: Meal) => {
    setLoggedMeals((prev) => [...prev, meal]);
    setSearchQuery('');
  };

  const macroPercent = (value: number, target: number) => {
    if (!target) {
      return 0;
    }
    return Math.min((value / target) * 100, 100);
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <ScrollView contentContainerStyle={styles.container}>
        <Text style={styles.title}>Nutrition</Text>

      <View style={styles.card}>
        <Text style={styles.section}>Daily Calories</Text>
        {loadingTargets ? (
          <ActivityIndicator size="small" color="#2f7d59" />
        ) : (
          <>
            <Text style={styles.bigValue}>
              {totals.calories} <Text style={styles.subValue}>/ {targets.calories} kcal</Text>
            </Text>
            <View style={styles.track}>
              <View style={[styles.fill, { width: `${caloriePercentage}%` }]} />
            </View>
            <Text style={styles.remainingText}>
              {Math.max(0, targets.calories - totals.calories)} kcal remaining
            </Text>
          </>
        )}
      </View>

      <View style={styles.card}>
        <Text style={styles.section}>Macros</Text>

        <Text style={styles.macroLabel}>Protein: {totals.protein}/{targets.protein} g</Text>
        <View style={styles.track}>
          <View style={[styles.fill, { width: `${macroPercent(totals.protein, targets.protein)}%` }]} />
        </View>

        <Text style={styles.macroLabel}>Carbs: {totals.carbs}/{targets.carbs} g</Text>
        <View style={styles.track}>
          <View style={[styles.fillPeach, { width: `${macroPercent(totals.carbs, targets.carbs)}%` }]} />
        </View>

        <Text style={styles.macroLabel}>Fats: {totals.fats}/{targets.fats} g</Text>
        <View style={styles.track}>
          <View style={[styles.fillRose, { width: `${macroPercent(totals.fats, targets.fats)}%` }]} />
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.section}>Add Meal</Text>
        <TextInput
          style={styles.input}
          placeholder="Search meal..."
          value={searchQuery}
          onChangeText={setSearchQuery}
        />

        {filteredMeals.map((meal) => (
          <Pressable key={meal.name} onPress={() => addMeal(meal)} style={styles.mealResult}>
            <Text style={styles.mealName}>{meal.name}</Text>
            <Text style={styles.mealMeta}>
              {meal.calories} kcal | P:{meal.protein} C:{meal.carbs} F:{meal.fats}
            </Text>
          </Pressable>
        ))}
      </View>

      {loggedMeals.length > 0 && (
        <View style={styles.card}>
          <Text style={styles.section}>Today&apos;s Meals</Text>
          {loggedMeals.map((meal, index) => (
            <View key={`${meal.name}-${index}`} style={styles.loggedMealRow}>
              <Text style={styles.mealName}>{meal.name}</Text>
              <Text style={styles.mealMeta}>{meal.calories} kcal</Text>
            </View>
          ))}
        </View>
      )}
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
    paddingBottom: 32,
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
  bigValue: {
    fontSize: 28,
    fontWeight: '700',
    color: '#121714',
  },
  subValue: {
    fontSize: 16,
    color: '#6d7471',
    fontWeight: '500',
  },
  remainingText: {
    fontSize: 12,
    color: '#6d7471',
  },
  macroLabel: {
    fontSize: 12,
    color: '#44504a',
    fontWeight: '600',
    marginTop: 2,
  },
  track: {
    height: 8,
    borderRadius: 99,
    backgroundColor: '#ebefed',
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    backgroundColor: '#2f7d59',
  },
  fillPeach: {
    height: '100%',
    backgroundColor: '#d18b54',
  },
  fillRose: {
    height: '100%',
    backgroundColor: '#c65f6b',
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
  mealResult: {
    borderWidth: 1,
    borderColor: '#e4e9e6',
    borderRadius: 10,
    padding: 10,
    gap: 4,
  },
  mealName: {
    fontSize: 13,
    fontWeight: '600',
    color: '#1b2d24',
  },
  mealMeta: {
    fontSize: 11,
    color: '#6d7471',
  },
  loggedMealRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: '#f0f3f1',
    paddingVertical: 8,
  },
});