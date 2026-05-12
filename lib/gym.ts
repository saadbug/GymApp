import {
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  collection,
  addDoc,
  query,
  orderBy,
  getDocs,
} from 'firebase/firestore';

import { db } from '@/firebaseConfig';

export type Goal = 'bulk' | 'maintain' | 'cut';
export type MembershipPlan = 'semester' | 'monthly';

export interface GoalTargets {
  calories: number;
  protein: number;
  carbs: number;
  fats: number;
}

export interface UserProfile {
  fullName: string;
  studentId: string;
  memberSince: string;
  membershipPlan: MembershipPlan;
  membershipExpiry?: string;
  weight: number;
  height: number;
  goal: Goal;
  targets: GoalTargets;
}

export type MealSource = 'preset' | 'custom' | 'openfoodfacts';

export interface Meal {
  name: string;
  calories: number;
  protein: number;
  carbs: number;
  fats: number;
  /** Portion size when values were scaled from per-100g data */
  portionGrams?: number;
  source?: MealSource;
}

export interface WorkoutSet {
  reps: number;
  weight: number;
  rpe: number;
}

export interface WorkoutExercise {
  name: string;
  sets: WorkoutSet[];
}

export const defaultTargets: GoalTargets = {
  calories: 0,
  protein: 0,
  carbs: 0,
  fats: 0,
};

export const defaultProfile: UserProfile = {
  fullName: '',
  studentId: '',
  memberSince: new Date().toISOString().slice(0, 10),
  membershipPlan: 'semester',
  weight: 0,
  height: 0,
  goal: 'maintain',
  targets: defaultTargets,
};

export const exercises = [
  'Bench Press',
  'Squat',
  'Deadlift',
  'Overhead Press',
  'Barbell Row',
  'Pull-ups',
  'Lat Pulldown',
  'Leg Press',
];

export const mealDatabase: Meal[] = [
  { name: 'Chicken Breast (100g)', calories: 165, protein: 31, carbs: 0, fats: 4 },
  { name: 'Grilled Salmon (100g)', calories: 208, protein: 20, carbs: 0, fats: 13 },
  { name: 'Brown Rice (100g)', calories: 112, protein: 3, carbs: 24, fats: 1 },
  { name: 'Eggs (2 whole)', calories: 156, protein: 12, carbs: 1, fats: 11 },
  { name: 'Greek Yogurt (150g)', calories: 100, protein: 17, carbs: 6, fats: 1 },
  { name: 'Banana', calories: 105, protein: 1, carbs: 27, fats: 0 },
  { name: 'Oatmeal (50g)', calories: 190, protein: 7, carbs: 34, fats: 3 },
  { name: 'Protein Shake', calories: 120, protein: 24, carbs: 3, fats: 1 },
  { name: 'Chicken Salad', calories: 350, protein: 28, carbs: 12, fats: 22 },
  { name: 'Peanut Butter (2 tbsp)', calories: 190, protein: 7, carbs: 7, fats: 16 },
  { name: 'Almonds (30g)', calories: 170, protein: 6, carbs: 6, fats: 15 },
  { name: 'White Rice (100g)', calories: 130, protein: 3, carbs: 28, fats: 0 },
  { name: 'Chapati (1 piece)', calories: 120, protein: 3, carbs: 20, fats: 3 },
  { name: 'Daal (150g)', calories: 180, protein: 12, carbs: 24, fats: 4 },
  { name: 'Biryani (1 plate)', calories: 490, protein: 18, carbs: 65, fats: 18 },
];

export function calculateTargets(weight: number, height: number, goal: Goal): GoalTargets {
  const bmr = 10 * weight + 6.25 * height - 5 * 25 + 5;
  const tdee = bmr * 1.55;

  let calories = Math.round(tdee);
  let proteinMultiplier = 1.8;
  let fatMultiplier = 0.8;

  if (goal === 'bulk') {
    calories = Math.round(tdee + 400);
    proteinMultiplier = 2.0;
    fatMultiplier = 0.9;
  }

  if (goal === 'cut') {
    calories = Math.round(tdee - 500);
    proteinMultiplier = 2.2;
    fatMultiplier = 0.7;
  }

  const protein = Math.round(weight * proteinMultiplier);
  const fats = Math.round(weight * fatMultiplier);
  const proteinCalories = protein * 4;
  const fatCalories = fats * 9;
  const carbCalories = calories - proteinCalories - fatCalories;
  const carbs = Math.max(0, Math.round(carbCalories / 4));

  return { calories, protein, carbs, fats };
}

export async function getUserProfile(uid: string): Promise<UserProfile | null> {
  const snap = await getDoc(doc(db, 'users', uid));
  if (!snap.exists()) {
    return null;
  }

  const data = snap.data() as Partial<UserProfile>;

  return {
    ...defaultProfile,
    ...data,
    targets: {
      ...defaultTargets,
      ...(data.targets ?? {}),
    },
  };
}

export async function saveUserProfile(uid: string, profile: UserProfile): Promise<void> {
  await setDoc(
    doc(db, 'users', uid),
    {
      ...profile,
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );
}

export async function saveWorkoutSession(
  uid: string,
  payload: {
    unit: 'kg' | 'lb';
    exercises: WorkoutExercise[];
    sessionDurationSec?: number;
  }
): Promise<void> {
  await addDoc(collection(db, 'users', uid, 'workouts'), {
    ...payload,
    createdAt: serverTimestamp(),
  });
}

export interface WeightProgressEntry {
  id: string;
  date: string;
  weightKg: number;
}

export async function addWeightProgress(
  uid: string,
  weightKg: number,
  dateIso: string
): Promise<void> {
  await addDoc(collection(db, 'users', uid, 'weightProgress'), {
    date: dateIso,
    weightKg,
    createdAt: serverTimestamp(),
  });
}

export async function listWeightProgress(uid: string): Promise<WeightProgressEntry[]> {
  const q = query(collection(db, 'users', uid, 'weightProgress'), orderBy('date', 'asc'));
  const snap = await getDocs(q);
  return snap.docs.map((d) => {
    const data = d.data();
    return {
      id: d.id,
      date: typeof data.date === 'string' ? data.date : '',
      weightKg: Number(data.weightKg) || 0,
    };
  });
}
