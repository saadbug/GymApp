/**
 * Open Food Facts — free community database (https://openfoodfacts.github.io/openfoodfacts-server/api/).
 * Nutrition is usually declared per 100 g/ml; we scale by portion grams for logging.
 */

import type { Meal } from '@/lib/gym';

const SEARCH_URL = 'https://world.openfoodfacts.org/cgi/search.pl';

/** Required by Open Food Facts fair-use policy */
const OFF_HEADERS = {
  Accept: 'application/json',
  'User-Agent': 'GikiGymApp/1.0 (Expo; educational use — https://openfoodfacts.org)',
};

export interface Per100Nutrition {
  calories: number;
  protein: number;
  carbs: number;
  fats: number;
}

export interface FoodSearchHit {
  code: string;
  name: string;
  brand: string;
  per100: Per100Nutrition;
}

function numFromNutriments(n: Record<string, unknown>, keys: string[]): number | null {
  for (const k of keys) {
    const raw = n[k];
    if (raw == null || raw === '') {
      continue;
    }
    const v = typeof raw === 'number' ? raw : Number(raw);
    if (Number.isFinite(v)) {
      return v;
    }
  }
  return null;
}

export function extractPer100FromNutriments(
  nutriments: Record<string, unknown> | undefined
): Per100Nutrition | null {
  if (!nutriments || typeof nutriments !== 'object') {
    return null;
  }
  const n = nutriments;

  let calories =
    numFromNutriments(n, ['energy-kcal_100g', 'energy-kcal', 'energy_kcal_100g']) ?? null;

  if (calories == null) {
    const kj = numFromNutriments(n, ['energy-kj_100g', 'energy-kj', 'energy_kj_100g']);
    if (kj != null) {
      calories = kj / 4.184;
    }
  }

  const protein = numFromNutriments(n, ['proteins_100g', 'protein_100g']) ?? 0;
  const carbs =
    numFromNutriments(n, ['carbohydrates_100g', 'carbohydrate_100g', 'carbohydrates']) ?? 0;
  const fats = numFromNutriments(n, ['fat_100g', 'fats_100g', 'fat']) ?? 0;

  if (calories == null && protein === 0 && carbs === 0 && fats === 0) {
    return null;
  }

  if (calories == null || calories <= 0) {
    calories = protein * 4 + carbs * 4 + fats * 9;
  }

  return {
    calories: Math.max(0, Math.round(calories * 10) / 10),
    protein: Math.round(protein * 100) / 100,
    carbs: Math.round(carbs * 100) / 100,
    fats: Math.round(fats * 100) / 100,
  };
}

export function scalePer100ToMeal(
  displayName: string,
  per100: Per100Nutrition,
  portionGrams: number
): Meal {
  const g = Math.max(1, Math.min(5000, portionGrams));
  const f = g / 100;
  return {
    name: `${displayName} (${Math.round(g)} g)`,
    calories: Math.round(per100.calories * f),
    protein: Math.round(per100.protein * f * 10) / 10,
    carbs: Math.round(per100.carbs * f * 10) / 10,
    fats: Math.round(per100.fats * f * 10) / 10,
    portionGrams: g,
    source: 'openfoodfacts',
  };
}

export async function searchOpenFoodFacts(query: string): Promise<FoodSearchHit[]> {
  const q = query.trim();
  if (q.length < 2) {
    return [];
  }

  const url = `${SEARCH_URL}?search_terms=${encodeURIComponent(q)}&search_simple=1&action=process&json=true&page_size=18`;

  const res = await fetch(url, { headers: OFF_HEADERS });
  if (!res.ok) {
    throw new Error(`Open Food Facts error (${res.status})`);
  }

  const data = (await res.json()) as {
    products?: Array<{
      code?: string;
      product_name?: string;
      product_name_en?: string;
      brands?: string;
      nutriments?: Record<string, unknown>;
    }>;
  };

  const products = data.products ?? [];
  const hits: FoodSearchHit[] = [];

  for (const p of products) {
    const per100 = extractPer100FromNutriments(p.nutriments);
    if (!per100) {
      continue;
    }
    const name =
      (p.product_name_en && String(p.product_name_en).trim()) ||
      (p.product_name && String(p.product_name).trim()) ||
      'Unknown product';
    if (!p.code) {
      continue;
    }
    hits.push({
      code: String(p.code),
      name,
      brand: p.brands ? String(p.brands).split(',')[0].trim() : '',
      per100,
    });
  }

  return hits;
}
