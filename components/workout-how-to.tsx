import { Image } from 'expo-image';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import {
  type CatalogExercise,
  buildImageUrls,
  loadExerciseCatalog,
  searchCatalog,
  suggestedForProgram,
} from '@/lib/exerciseCatalog';

const C = {
  bg: '#f6f8f7',
  surface: '#ffffff',
  text: '#121714',
  muted: '#6d7471',
  subtle: '#8a9490',
  border: '#e4eae6',
  borderStrong: '#d7ddda',
  accent: '#4a8f6f',
  accentDark: '#2f7d59',
  accentSoft: '#e6f0eb',
};

type Props = {
  gymExerciseNames: readonly string[];
  onAddToWorkoutLog: (movementName: string) => void;
};

export function WorkoutHowToPanel({ gymExerciseNames, onAddToWorkoutLog }: Props) {
  const [catalog, setCatalog] = useState<CatalogExercise[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [detail, setDetail] = useState<CatalogExercise | null>(null);
  const [demoFrame, setDemoFrame] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    loadExerciseCatalog()
      .then((data) => {
        if (!cancelled) {
          setCatalog(data);
          setLoadError(null);
        }
      })
      .catch((e: unknown) => {
        if (!cancelled) {
          setLoadError(e instanceof Error ? e.message : 'Failed to load exercises');
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const suggestions = useMemo(() => {
    if (!catalog) {
      return [];
    }
    return suggestedForProgram(catalog, gymExerciseNames);
  }, [catalog, gymExerciseNames]);

  const searchResults = useMemo(() => {
    if (!catalog || query.trim().length < 2) {
      return [];
    }
    return searchCatalog(catalog, query, 20);
  }, [catalog, query]);

  useEffect(() => {
    if (!detail) {
      setDemoFrame(0);
      return;
    }
    const urls = buildImageUrls(detail);
    if (urls.length < 2) {
      return;
    }
    const id = setInterval(() => {
      setDemoFrame((f) => (f + 1) % urls.length);
    }, 900);
    return () => clearInterval(id);
  }, [detail]);

  const closeDetail = useCallback(() => {
    setDetail(null);
    setDemoFrame(0);
  }, []);

  const detailUrls = detail ? buildImageUrls(detail) : [];

  return (
    <View style={styles.card}>
      <Text style={styles.sectionTitle}>How to</Text>
      <Text style={styles.lead}>
        Look up movements from an open exercise catalog. Illustrations alternate between image
        frames (similar to a flip-book — not full GIF video). Search below or jump to a gym lift.
      </Text>

      {loading ? (
        <ActivityIndicator style={styles.loader} color={C.accentDark} />
      ) : loadError ? (
        <Text style={styles.errorText}>{loadError}</Text>
      ) : (
        <>
          <TextInput
            style={styles.search}
            placeholder="Search exercises (e.g. bench, squat, pull)"
            placeholderTextColor={C.subtle}
            value={query}
            onChangeText={setQuery}
          />
          <Text style={styles.searchHint}>Type at least 2 letters to search the full catalog.</Text>

          {suggestions.length > 0 ? (
            <>
              <Text style={styles.subheading}>Your gym lifts</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chipRow}>
                {suggestions.map(({ label, exercise }) => (
                  <Pressable
                    key={label}
                    onPress={() => setDetail(exercise)}
                    style={styles.chip}>
                    <Text style={styles.chipLabel}>{label}</Text>
                    <Text style={styles.chipSub} numberOfLines={1}>
                      {exercise.name}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>
            </>
          ) : null}

          {searchResults.length > 0 ? (
            <>
              <Text style={styles.subheading}>Results</Text>
              <View style={styles.resultList}>
                {searchResults.map((ex) => (
                  <Pressable key={ex.id} onPress={() => setDetail(ex)} style={styles.resultRow}>
                    <ExerciseThumb exercise={ex} />
                    <View style={styles.resultText}>
                      <Text style={styles.resultName} numberOfLines={2}>
                        {ex.name}
                      </Text>
                      <Text style={styles.resultMeta}>
                        {ex.equipment ?? 'Body'} · {ex.primaryMuscles?.slice(0, 2).join(', ')}
                      </Text>
                    </View>
                    <Text style={styles.chevron}>›</Text>
                  </Pressable>
                ))}
              </View>
            </>
          ) : query.trim().length >= 2 ? (
            <Text style={styles.emptySearch}>No matches — try another keyword.</Text>
          ) : null}

          <Text style={styles.attribution}>
            Exercise data & images: open-source free-exercise-db (GitHub). Use at your own risk;
            always prioritize form coaching when needed.
          </Text>
        </>
      )}

      <Modal visible={detail !== null} animationType="slide" transparent onRequestClose={closeDetail}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <ScrollView contentContainerStyle={styles.modalScroll}>
              {detail ? (
                <>
                  <View style={styles.modalHeader}>
                    <Text style={styles.modalTitle}>{detail.name}</Text>
                    <Pressable onPress={closeDetail} hitSlop={12}>
                      <Text style={styles.modalClose}>Close</Text>
                    </Pressable>
                  </View>
                  <Text style={styles.modalMeta}>
                    {detail.equipment ?? 'Bodyweight / unspecified'} · {detail.category}
                  </Text>

                  {detailUrls.length > 0 ? (
                    <Image
                      source={{ uri: detailUrls[demoFrame % detailUrls.length] }}
                      style={styles.heroImage}
                      contentFit="contain"
                      transition={200}
                    />
                  ) : (
                    <Text style={styles.noImage}>No illustration available for this entry.</Text>
                  )}
                  {detailUrls.length > 1 ? (
                    <Text style={styles.flipHint}>Alternating frames demonstrate start / end positions.</Text>
                  ) : null}

                  <Text style={styles.stepsTitle}>Steps</Text>
                  {detail.instructions.map((step, i) => (
                    <View key={`${detail.id}-step-${i}`} style={styles.stepRow}>
                      <Text style={styles.stepNum}>{i + 1}</Text>
                      <Text style={styles.stepText}>{step}</Text>
                    </View>
                  ))}

                  <Pressable
                    style={styles.addBtn}
                    onPress={() => {
                      onAddToWorkoutLog(detail.name);
                      closeDetail();
                    }}>
                    <Text style={styles.addBtnText}>Add to workout log</Text>
                  </Pressable>
                </>
              ) : null}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

function ExerciseThumb({ exercise }: { exercise: CatalogExercise }) {
  const urls = buildImageUrls(exercise);
  const uri = urls[0];
  if (!uri) {
    return <View style={[styles.thumb, styles.thumbPlaceholder]} />;
  }
  return <Image source={{ uri }} style={styles.thumb} contentFit="cover" transition={150} />;
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: C.surface,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: C.border,
    gap: 8,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: C.muted,
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  lead: {
    fontSize: 12,
    color: C.subtle,
    lineHeight: 17,
  },
  loader: {
    marginVertical: 12,
  },
  errorText: {
    color: '#be3f4f',
    fontSize: 13,
  },
  search: {
    marginTop: 6,
    borderWidth: 1,
    borderColor: C.borderStrong,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 14,
    backgroundColor: C.bg,
    color: C.text,
  },
  searchHint: {
    fontSize: 11,
    color: C.subtle,
  },
  subheading: {
    marginTop: 10,
    fontSize: 12,
    fontWeight: '700',
    color: C.accentDark,
  },
  chipRow: {
    gap: 10,
    paddingVertical: 6,
  },
  chip: {
    backgroundColor: C.accentSoft,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: C.border,
    maxWidth: 220,
  },
  chipLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: C.accentDark,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  chipSub: {
    marginTop: 4,
    fontSize: 12,
    color: C.text,
    fontWeight: '600',
  },
  resultList: {
    gap: 8,
    marginTop: 6,
  },
  resultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: C.bg,
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: C.border,
  },
  thumb: {
    width: 52,
    height: 52,
    borderRadius: 10,
    backgroundColor: '#eef1ee',
  },
  thumbPlaceholder: {
    borderWidth: 1,
    borderColor: C.border,
  },
  resultText: {
    flex: 1,
  },
  resultName: {
    fontSize: 14,
    fontWeight: '600',
    color: C.text,
  },
  resultMeta: {
    marginTop: 3,
    fontSize: 11,
    color: C.muted,
  },
  chevron: {
    fontSize: 22,
    color: C.borderStrong,
    fontWeight: '300',
  },
  emptySearch: {
    fontSize: 12,
    color: C.subtle,
    fontStyle: 'italic',
    marginTop: 6,
  },
  attribution: {
    marginTop: 10,
    fontSize: 10,
    color: C.subtle,
    lineHeight: 14,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(18, 39, 28, 0.5)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    maxHeight: '92%',
    backgroundColor: C.surface,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingBottom: 28,
    borderWidth: 1,
    borderColor: C.border,
  },
  modalScroll: {
    padding: 18,
    gap: 10,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 12,
  },
  modalTitle: {
    flex: 1,
    fontSize: 18,
    fontWeight: '700',
    color: C.text,
  },
  modalClose: {
    fontSize: 14,
    fontWeight: '700',
    color: C.accentDark,
  },
  modalMeta: {
    fontSize: 12,
    color: C.muted,
  },
  heroImage: {
    width: '100%',
    height: 220,
    marginTop: 8,
    borderRadius: 14,
    backgroundColor: C.bg,
  },
  noImage: {
    marginTop: 8,
    fontSize: 13,
    color: C.subtle,
    fontStyle: 'italic',
  },
  flipHint: {
    fontSize: 11,
    color: C.subtle,
    fontStyle: 'italic',
    marginTop: 4,
  },
  stepsTitle: {
    marginTop: 12,
    fontSize: 13,
    fontWeight: '700',
    color: C.text,
  },
  stepRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 8,
  },
  stepNum: {
    width: 22,
    fontSize: 13,
    fontWeight: '800',
    color: C.accentDark,
  },
  stepText: {
    flex: 1,
    fontSize: 13,
    color: '#43514b',
    lineHeight: 19,
  },
  addBtn: {
    marginTop: 18,
    backgroundColor: C.accentDark,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
  },
  addBtnText: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '700',
  },
});
