// How Meals looks and filters, as in the hub's Meals page: the Recipes filters and sort, the "recently viewed" list, minutes in
// words, and a colour and icon for each meal. Pure, so it is tested without a screen (tests/meals-look.test.ts).
import { recipeMatches, type MealType, type Recipe, type RecipesData } from './recipes-logic.ts';

export type ViewMode = 'list' | 'tile';
export type MealsPrefs = { view: ViewMode; keepAwake: boolean; favourites: boolean; recentCount: 6 | 12 | 24 };
export const DEFAULT_MEALS_PREFS: MealsPrefs = { view: 'list', keepAwake: false, favourites: true, recentCount: 12 };

export function parseMealsPrefs(raw: unknown): MealsPrefs {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    view: r.view === 'tile' ? 'tile' : 'list',
    keepAwake: r.keepAwake === true,
    favourites: r.favourites !== false,
    recentCount: r.recentCount === 6 || r.recentCount === 24 ? r.recentCount : 12,
  };
}

export type Mode = 'all' | 'courses' | 'categories' | 'collections' | 'favourites' | 'recent';
export type Sort = 'default' | 'rating' | 'time' | 'name';
export type RecipeFilter = { text: string; mode: Mode; courses: string[]; categories: string[]; collections: string[]; sort: Sort; stars: number };
export const NO_FILTER: RecipeFilter = { text: '', mode: 'all', courses: [], categories: [], collections: [], sort: 'default', stars: 0 };

/** A sort or a minimum rating is on (the filter button shows a dot). */
export const hasActiveFilter = (f: RecipeFilter): boolean => f.sort !== 'default' || f.stars > 0;

/** Total minutes: the recipe's own total, or prep and cook added. */
export const totalMinutes = (r: Pick<Recipe, 'total_time' | 'prep_time' | 'cook_time'>): number | null => r.total_time || ((r.prep_time ?? 0) + (r.cook_time ?? 0)) || null;

/** "50m", "2h", "3h 20m": the short form on the recipe list. */
export function shortTime(min: number | null | undefined): string {
  if (!min) return '';
  if (min < 60) return `${min}m`;
  return min % 60 ? `${Math.floor(min / 60)}h ${min % 60}m` : `${Math.floor(min / 60)}h`;
}
/** "15 min", "1h 30m": the form on a recipe's own page. */
export function longTime(min: number | null | undefined): string {
  if (!min) return '';
  if (min < 60) return `${min} min`;
  return min % 60 ? `${Math.floor(min / 60)}h ${min % 60}m` : `${Math.floor(min / 60)}h`;
}
/** "50 min", "3 h 20 min": on the meal planner. */
export function plannerTime(min: number | null | undefined): string {
  if (!min) return '';
  if (min < 60) return `${min} min`;
  return min % 60 ? `${Math.floor(min / 60)} h ${min % 60} min` : `${Math.floor(min / 60)} h`;
}

export type Facets = { courses: [string, number][]; categories: [string, number][]; collections: [string, number][] };
const count = (list: string[][]): [string, number][] => {
  const m = new Map<string, number>();
  for (const l of list) for (const v of l) m.set(v, (m.get(v) ?? 0) + 1);
  return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0]));
};
/** The courses, categories and collections in use, with how many recipes each has. */
export const facets = (data: RecipesData): Facets => ({
  courses: count(data.recipes.map(r => r.courses)),
  categories: count(data.recipes.map(r => r.categories)),
  collections: count(data.recipes.map(r => r.collections)),
});

/** Recipes recently opened, newest first, only those that still exist. */
export const recentRecipes = (data: RecipesData, ids: string[], limit: number): Recipe[] =>
  ids.map(id => data.recipes.find(r => r.id === id)).filter((r): r is Recipe => !!r).slice(0, limit);

/** The Recipes list for a filter: text, then the chosen courses/categories/collections, then Favourites or Recent, rating, sort. */
export function filterRecipes(data: RecipesData, f: RecipeFilter, recentIds: string[], recentCount: number): Recipe[] {
  const any = (picked: string[], have: string[]) => !picked.length || have.some(h => picked.includes(h));
  let list = data.recipes.filter(r => recipeMatches(r, f.text) && any(f.courses, r.courses) && any(f.categories, r.categories) && any(f.collections, r.collections));
  if (f.mode === 'favourites') list = list.filter(r => r.is_favourite);
  if (f.mode === 'recent') {
    const keep = new Set(list.map(r => r.id));
    list = recentRecipes(data, recentIds, recentCount).filter(r => keep.has(r.id));
  }
  if (f.stars > 0) list = list.filter(r => (r.rating ?? 0) >= f.stars);
  if (f.sort === 'rating') list = [...list].sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0));
  else if (f.sort === 'time') list = [...list].sort((a, b) => (totalMinutes(a) ?? 9999) - (totalMinutes(b) ?? 9999));
  else if (f.sort === 'name') list = [...list].sort((a, b) => a.name.localeCompare(b.name));
  return list;
}

export type RecipeSection = { id: 'fav' | 'all'; label: string; items: Recipe[] };
/** Favourites first (when shown and nothing narrows the list), then "All recipes". With one group the heading is dropped. */
export function recipeSections(list: Recipe[], f: RecipeFilter, showFavourites: boolean): RecipeSection[] {
  const plain = f.mode === 'all' && !f.text.trim() && f.sort === 'default' && f.stars === 0 && !f.courses.length && !f.categories.length && !f.collections.length;
  if (!list.length) return [];
  if (showFavourites && plain) {
    const fav = list.filter(r => r.is_favourite);
    const rest = list.filter(r => !r.is_favourite);
    if (fav.length) return [{ id: 'fav', label: 'Favourites', items: fav }, ...(rest.length ? [{ id: 'all' as const, label: 'All Recipes', items: rest }] : [])];
  }
  return [{ id: 'all', label: f.mode === 'all' ? 'All Recipes' : '', items: list }];
}

// ---- the meals themselves ----

export type MealStyle = { icon: string; dark: string; light: string };
const STYLE: Record<MealType, MealStyle> = {
  breakfast: { icon: 'weather-sunny', dark: '#FFB454', light: '#9A5A0B' },
  lunch: { icon: 'silverware-fork-knife', dark: '#6CB6FF', light: '#2A5DA8' },
  dinner: { icon: 'weather-night', dark: '#C79BFF', light: '#6A3FA8' },
  snack: { icon: 'coffee-outline', dark: '#FF8FB8', light: '#B03A6E' },
  dessert: { icon: 'cupcake', dark: '#5CCBDC', light: '#0E6B7A' },
};
export const mealIcon = (m: MealType): string => STYLE[m].icon;
export const mealHue = (m: MealType, dark: boolean): string => (dark ? STYLE[m].dark : STYLE[m].light);
/** The meals the planner shows a slot for, in order (the hub's four; a dessert planned from the recipe page still shows). */
export const SLOTS: MealType[] = ['breakfast', 'lunch', 'dinner', 'snack'];

/** A colour with some see-through, for the tile behind an icon. */
export function tint(hex: string, alpha: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}
