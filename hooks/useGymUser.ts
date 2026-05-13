import { useCallback, useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import { onAuthStateChanged, signInAnonymously, signOut } from 'firebase/auth';

import { auth } from '@/firebaseConfig';
import { friendlyFirebaseMessage } from '@/lib/firebaseErrors';
import { getOrCreateLocalUserId } from '@/lib/localGymStore';
import type { GymBackend } from '@/lib/gymRepository';

export type { GymBackend };

export type CloudSignInResult =
  | { ok: true }
  | { ok: false; message: string };

export function useGymUser() {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [localUid, setLocalUid] = useState<string | null>(null);
  const [localReady, setLocalReady] = useState(false);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  useEffect(() => {
    void (async () => {
      try {
        const id = await getOrCreateLocalUserId();
        setLocalUid(id);
      } finally {
        setLocalReady(true);
      }
    })();
  }, []);

  const backend: GymBackend | null = useMemo(() => {
    if (!authReady || !localReady || !localUid) {
      return null;
    }
    if (firebaseUser) {
      return { kind: 'cloud', uid: firebaseUser.uid };
    }
    return { kind: 'device', uid: localUid };
  }, [authReady, localReady, firebaseUser, localUid]);

  const tryCloudSignIn = useCallback(async (): Promise<CloudSignInResult> => {
    try {
      await signInAnonymously(auth);
      return { ok: true };
    } catch (e: unknown) {
      return {
        ok: false,
        message: friendlyFirebaseMessage(e, 'Could not sign in to the cloud.'),
      };
    }
  }, []);

  const signOutCloud = useCallback(async () => {
    if (auth.currentUser) {
      await signOut(auth);
    }
  }, []);

  return {
    ready: authReady && localReady && backend !== null,
    backend,
    isCloud: backend?.kind === 'cloud',
    firebaseUser: firebaseUser ?? null,
    tryCloudSignIn,
    signOutCloud,
  };
}
