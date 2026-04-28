import { useEffect, useMemo, useState } from 'react';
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
import { onAuthStateChanged, signInAnonymously, signOut } from 'firebase/auth';

import { auth } from '@/firebaseConfig';
import {
  calculateTargets,
  defaultProfile,
  Goal,
  getUserProfile,
  saveUserProfile,
  UserProfile,
} from '@/lib/gym';

const goalOptions: { value: Goal; label: string }[] = [
  { value: 'bulk', label: 'Bulk' },
  { value: 'maintain', label: 'Maingain' },
  { value: 'cut', label: 'Cut' },
];

export default function MemberScreen() {
  const [userUid, setUserUid] = useState<string | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [saving, setSaving] = useState(false);
  const [signingIn, setSigningIn] = useState(false);

  const [profile, setProfile] = useState<UserProfile>(defaultProfile);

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
              {saving ? 'Saving...' : signingIn ? 'Signing in...' : 'Calculate Targets & Save'}
            </Text>
          </Pressable>
        </View>

        <View style={styles.card}>
          <Text style={styles.section}>Daily Targets</Text>
          {loadingProfile ? (
            <ActivityIndicator size="small" color="#2f7d59" />
          ) : (
            <View style={styles.targetsGrid}>
              <View style={styles.targetCell}>
                <Text style={styles.targetLabel}>Calories</Text>
                <Text style={styles.targetValue}>{profile.targets.calories} kcal</Text>
              </View>
              <View style={styles.targetCell}>
                <Text style={styles.targetLabel}>Protein</Text>
                <Text style={styles.targetValue}>{profile.targets.protein} g</Text>
              </View>
              <View style={styles.targetCell}>
                <Text style={styles.targetLabel}>Carbs</Text>
                <Text style={styles.targetValue}>{profile.targets.carbs} g</Text>
              </View>
              <View style={styles.targetCell}>
                <Text style={styles.targetLabel}>Fats</Text>
                <Text style={styles.targetValue}>{profile.targets.fats} g</Text>
              </View>
            </View>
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
  targetsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  targetCell: {
    width: '48%',
    backgroundColor: '#f3f7f5',
    borderRadius: 10,
    padding: 10,
  },
  targetLabel: {
    fontSize: 11,
    color: '#6d7471',
  },
  targetValue: {
    marginTop: 3,
    fontSize: 14,
    fontWeight: '700',
    color: '#1b2d24',
  },
});
