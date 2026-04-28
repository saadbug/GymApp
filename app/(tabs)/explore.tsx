import { useMemo, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { auth } from '@/firebaseConfig';
import { exercises, saveWorkoutSession } from '@/lib/gym';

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

export default function LogScreen() {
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

  const canSave = useMemo(() => {
    return exerciseBlocks.some((block) => block.sets.length > 0);
  }, [exerciseBlocks]);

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
    setOpenDropdownId(null); // Close dropdown after selection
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

    const currentUser = auth.currentUser;
    if (!currentUser) {
      Alert.alert('Sign in required', 'Please sign in from the Member tab before saving workouts.');
      return;
    }

    const payload = exerciseBlocks.map((block) => ({
      name: block.name,
      sets: block.sets.map((set) => ({
        reps: Number(set.reps) || 0,
        weight: Number(set.weight) || 0,
        rpe: set.rpe,
      })),
    }));

    setSaving(true);
    try {
      await saveWorkoutSession(currentUser.uid, {
        unit,
        exercises: payload,
      });
      Alert.alert('Saved', 'Workout session has been saved to Firestore.');
    } catch (error: any) {
      Alert.alert('Save failed', error?.message ?? 'Could not save workout session.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.headerRow}>
          <Text style={styles.title}>Log Workout</Text>
          <Pressable onPress={() => setUnit((prev) => (prev === 'kg' ? 'lb' : 'kg'))} style={styles.unitPill}>
            <Text style={styles.unitText}>{unit.toUpperCase()}</Text>
          </Pressable>
        </View>

      {exerciseBlocks.map((block) => (
        <View key={block.id} style={styles.blockCard}>
          <View style={styles.blockHeader}>
            <Text style={styles.inputLabel}>Exercise</Text>
            <Pressable onPress={() => removeExerciseBlock(block.id)}>
              <Text style={styles.removeText}>Remove</Text>
            </Pressable>
          </View>

          <View style={styles.dropdownContainer}>
            <Pressable
              onPress={() => toggleDropdown(block.id)}
              style={styles.dropdownButton}>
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
                      style={[
                        styles.dropdownItem,
                        block.name === name && styles.dropdownItemActive
                      ]}>
                      <Text
                        style={[
                          styles.dropdownItemText,
                          block.name === name && styles.dropdownItemTextActive
                        ]}>
                        {name}
                      </Text>
                      {block.name === name && <Text style={styles.checkmark}>✓</Text>}
                    </Pressable>
                  ))}
                </ScrollView>
              </View>
            )}
          </View>

          {block.sets.map((set, setIndex) => (
            <View key={set.id} style={styles.setRow}>
              <Text style={styles.setNumber}>{setIndex + 1}</Text>
              <TextInput
                value={set.weight}
                onChangeText={(value) => updateSetField(block.id, set.id, 'weight', value)}
                keyboardType="numeric"
                style={styles.numberInput}
                placeholder="Weight"
              />
              <TextInput
                value={set.reps}
                onChangeText={(value) => updateSetField(block.id, set.id, 'reps', value)}
                keyboardType="numeric"
                style={styles.numberInput}
                placeholder="Reps"
              />
              <View style={styles.rpeWrap}>
                <Pressable
                  onPress={() => updateSetRpe(block.id, set.id, Math.max(1, set.rpe - 1))}
                  style={styles.rpeButton}>
                  <Text style={styles.rpeButtonText}>-</Text>
                </Pressable>
                <Text style={styles.rpeValue}>{set.rpe}</Text>
                <Pressable
                  onPress={() => updateSetRpe(block.id, set.id, Math.min(10, set.rpe + 1))}
                  style={styles.rpeButton}>
                  <Text style={styles.rpeButtonText}>+</Text>
                </Pressable>
              </View>
              {block.sets.length > 1 && (
                <Pressable onPress={() => removeSet(block.id, set.id)}>
                  <Text style={styles.removeText}>x</Text>
                </Pressable>
              )}
            </View>
          ))}

          <Pressable onPress={() => addSet(block.id)} style={styles.secondaryButton}>
            <Text style={styles.secondaryButtonText}>Add Set</Text>
          </Pressable>
        </View>
      ))}

      <Pressable onPress={addExerciseBlock} style={styles.addExerciseButton}>
        <Text style={styles.addExerciseText}>Add Exercise</Text>
      </Pressable>

      <Pressable
        onPress={handleSaveSession}
        disabled={!canSave || saving}
        style={[styles.saveButton, (!canSave || saving) && styles.disabledButton]}>
        <Text style={styles.saveButtonText}>{saving ? 'Saving...' : 'Save Session'}</Text>
      </Pressable>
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
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
    color: '#121714',
  },
  unitPill: {
    backgroundColor: '#e9eeeb',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  unitText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#53645c',
  },
  blockCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 12,
    gap: 10,
  },
  blockHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  inputLabel: {
    fontSize: 12,
    color: '#6d7471',
    fontWeight: '600',
  },
  removeText: {
    color: '#be3f4f',
    fontSize: 12,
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
    backgroundColor: '#f3f6f4',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#d7ddda',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  dropdownButtonText: {
    fontSize: 14,
    color: '#121714',
    fontWeight: '600',
  },
  dropdownIcon: {
    fontSize: 12,
    color: '#6d7471',
  },
  dropdownList: {
    position: 'absolute',
    top: 44,
    left: 0,
    right: 0,
    backgroundColor: '#ffffff',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#d7ddda',
    maxHeight: 200,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
    zIndex: 1001,
  },
  dropdownScroll: {
    maxHeight: 200,
  },
  dropdownItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f3f1',
  },
  dropdownItemActive: {
    backgroundColor: '#e6f0eb',
  },
  dropdownItemText: {
    fontSize: 13,
    color: '#43514b',
  },
  dropdownItemTextActive: {
    color: '#2d6c4f',
    fontWeight: '600',
  },
  checkmark: {
    fontSize: 14,
    color: '#2f7d59',
    fontWeight: '700',
  },
  setRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  setNumber: {
    width: 14,
    fontSize: 12,
    color: '#6d7471',
    fontWeight: '600',
  },
  numberInput: {
    flex: 1,
    backgroundColor: '#f3f6f4',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13,
    color: '#121714',
  },
  rpeWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  rpeButton: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#e9eeeb',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rpeButtonText: {
    fontSize: 14,
    color: '#43514b',
    fontWeight: '700',
  },
  rpeValue: {
    width: 20,
    textAlign: 'center',
    fontSize: 12,
    fontWeight: '700',
    color: '#2d6c4f',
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
  addExerciseButton: {
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#c7cfca',
    borderStyle: 'dashed',
    paddingVertical: 12,
    alignItems: 'center',
  },
  addExerciseText: {
    color: '#43514b',
    fontSize: 14,
    fontWeight: '600',
  },
  saveButton: {
    borderRadius: 12,
    backgroundColor: '#2f7d59',
    paddingVertical: 14,
    alignItems: 'center',
  },
  saveButtonText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '700',
  },
  disabledButton: {
    opacity: 0.5,
  },
});
