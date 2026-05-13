import { collection, getCountFromServer } from 'firebase/firestore';

import { db } from '@/firebaseConfig';
import {
  addWeightProgress,
  getUserProfile,
  listWeightProgress,
  saveUserProfile,
  saveWorkoutSession,
  type UserProfile,
  type WeightProgressEntry,
  type WorkoutExercise,
} from '@/lib/gym';
import {
  addLocalWeight,
  addLocalWorkout,
  countLocalWorkouts,
  listLocalWeights,
  loadLocalProfile,
  saveLocalProfile,
} from '@/lib/localGymStore';

export type GymBackend = { kind: 'cloud'; uid: string } | { kind: 'device'; uid: string };

export async function repoGetProfile(backend: GymBackend): Promise<UserProfile | null> {
  if (backend.kind === 'cloud') {
    return getUserProfile(backend.uid);
  }
  return loadLocalProfile();
}

export async function repoSaveProfile(backend: GymBackend, profile: UserProfile): Promise<void> {
  if (backend.kind === 'cloud') {
    await saveUserProfile(backend.uid, profile);
    return;
  }
  await saveLocalProfile(profile);
}

export async function repoListWeights(backend: GymBackend): Promise<WeightProgressEntry[]> {
  if (backend.kind === 'cloud') {
    return listWeightProgress(backend.uid);
  }
  return listLocalWeights();
}

export async function repoAddWeight(
  backend: GymBackend,
  weightKg: number,
  dateIso: string
): Promise<void> {
  if (backend.kind === 'cloud') {
    await addWeightProgress(backend.uid, weightKg, dateIso);
    return;
  }
  await addLocalWeight(weightKg, dateIso);
}

export async function repoSaveWorkout(
  backend: GymBackend,
  payload: {
    unit: 'kg' | 'lb';
    exercises: WorkoutExercise[];
    sessionDurationSec?: number;
  }
): Promise<void> {
  if (backend.kind === 'cloud') {
    await saveWorkoutSession(backend.uid, payload);
    return;
  }
  await addLocalWorkout(payload);
}

export async function repoWorkoutCount(backend: GymBackend): Promise<number> {
  if (backend.kind === 'cloud') {
    const snap = await getCountFromServer(collection(db, 'users', backend.uid, 'workouts'));
    return snap.data().count;
  }
  return countLocalWorkouts();
}
