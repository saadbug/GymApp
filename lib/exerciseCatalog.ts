/**
 * Open exercise catalog (yuhonas/free-exercise-db).
 * Images are paired JPG frames (often start/end position); we flip between them for a simple demo.
 */

export interface CatalogExercise {
  id: string;
  name: string;
  instructions: string[];
  images: string[];
  primaryMuscles: string[];
  secondaryMuscles?: string[];
  equipment: string | null;
  category: string;
}

const CATALOG_JSON_URL =
  'https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/dist/exercises.json';

export const CATALOG_IMAGE_BASE =
  'https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises/';

let cache: CatalogExercise[] | null = null;

export async function loadExerciseCatalog(): Promise<CatalogExercise[]> {
  if (cache) {
    return cache;
  }
  const res = await fetch(CATALOG_JSON_URL);
  if (!res.ok) {
    throw new Error(`Exercise catalog HTTP ${res.status}`);
  }
  const data = (await res.json()) as CatalogExercise[];
  cache = data;
  return data;
}

export function buildImageUrls(exercise: CatalogExercise): string[] {
  return exercise.images.map((p) => `${CATALOG_IMAGE_BASE}${p}`);
}

export function searchCatalog(
  all: CatalogExercise[],
  query: string,
  limit = 24
): CatalogExercise[] {
  const q = query.trim().toLowerCase();
  if (!q) {
    return [];
  }
  return all.filter((e) => e.name.toLowerCase().includes(q)).slice(0, limit);
}

/** Best-effort match from a short gym label (e.g. "Bench Press") to a catalog movement name. */
export function matchCatalogForGymName(
  all: CatalogExercise[],
  gymLabel: string
): CatalogExercise | null {
  const normalized = gymLabel.toLowerCase().replace(/-/g, ' ');
  const words = normalized.split(/\s+/).filter(Boolean);

  const scored = all
    .map((e) => {
      const en = e.name.toLowerCase();
      let score = 0;
      if (en.includes(normalized)) {
        score += 100;
      }
      for (const w of words) {
        if (en.includes(w)) {
          score += 12;
        }
      }
      if (en.startsWith(normalized)) {
        score += 40;
      }
      return { e, score };
    })
    .filter((x) => x.score >= 12)
    .sort((a, b) => b.score - a.score || a.e.name.length - b.e.name.length);

  return scored[0]?.e ?? null;
}

export function suggestedForProgram(
  all: CatalogExercise[],
  gymLabels: readonly string[]
): { label: string; exercise: CatalogExercise }[] {
  const out: { label: string; exercise: CatalogExercise }[] = [];
  for (const label of gymLabels) {
    const m = matchCatalogForGymName(all, label);
    if (m) {
      out.push({ label, exercise: m });
    }
  }
  return out;
}
