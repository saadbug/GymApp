import AsyncStorage from '@react-native-async-storage/async-storage';

import type { UserProfile, WeightProgressEntry, WorkoutExercise } from '@/lib/gym';

const K = {
  localUid: '@giki_gym/local_uid',
  profile: '@giki_gym/local_profile',
  weights: '@giki_gym/local_weights',
  workouts: '@giki_gym/local_workouts',
} as const;

function generateId() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export async function getOrCreateLocalUserId(): Promise<string> {
  const existing = await AsyncStorage.getItem(K.localUid);
  if (existing) {
    return existing;
  }
  const id = `local_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;
  await AsyncStorage.setItem(K.localUid, id);
  return id;
}

export async function loadLocalProfile(): Promise<UserProfile | null> {
  const raw = await AsyncStorage.getItem(K.profile);
  if (!raw) {
    return null;
  }
  try {
    return JSON.parse(raw) as UserProfile;
  } catch {
    return null;
  }
}

export async function saveLocalProfile(profile: UserProfile): Promise<void> {
  await AsyncStorage.setItem(K.profile, JSON.stringify(profile));
}

export async function listLocalWeights(): Promise<WeightProgressEntry[]> {
  const raw = await AsyncStorage.getItem(K.weights);
  if (!raw) {
    return [];
  }
  try {
    const parsed = JSON.parse(raw) as WeightProgressEntry[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function addLocalWeight(weightKg: number, dateIso: string): Promise<void> {
  const rows = await listLocalWeights();
  const next: WeightProgressEntry[] = [
    ...rows,
    { id: generateId(), date: dateIso, weightKg },
  ].sort((a, b) => a.date.localeCompare(b.date));
  await AsyncStorage.setItem(K.weights, JSON.stringify(next));
}

export interface LocalWorkoutRecord {
  id: string;
  unit: 'kg' | 'lb';
  exercises: WorkoutExercise[];
  sessionDurationSec?: number;
  createdAtMs: number;
}

export async function listLocalWorkouts(): Promise<LocalWorkoutRecord[]> {
  const raw = await AsyncStorage.getItem(K.workouts);
  if (!raw) {
    return [];
  }
  try {
    const parsed = JSON.parse(raw) as LocalWorkoutRecord[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function addLocalWorkout(payload: {
  unit: 'kg' | 'lb';
  exercises: WorkoutExercise[];
  sessionDurationSec?: number;
}): Promise<void> {
  const rows = await listLocalWorkouts();
  const rec: LocalWorkoutRecord = {
    id: generateId(),
    unit: payload.unit,
    exercises: payload.exercises,
    sessionDurationSec: payload.sessionDurationSec,
    createdAtMs: Date.now(),
  };
  await AsyncStorage.setItem(K.workouts, JSON.stringify([...rows, rec]));
}

export async function countLocalWorkouts(): Promise<number> {
  const rows = await listLocalWorkouts();
  return rows.length;
}
