// The Meals rules: recipes, the weekly meal plan, searching, and scaling a recipe to a number of servings.
// The recipe and meal plan shapes are the Family Hub integration's (recipes/models.py), so they can be synced later.
import { addDays, diffDays, type Day, isValidDay } from './dates.ts';
import { newId } from './chores-logic.ts';

export const MEAL_TYPES = ['breakfast', 'lunch', 'dinner', 'snack', 'dessert'] as const;
export type MealType = (typeof MEAL_TYPES)[number];

export type Ingredient = { name: string; amount?: string | null; unit?: string | null; notes?: string | null; is_heading?: boolean };
export type Recipe = {
  id: string; name: string; ingredients: Ingredient[]; instructions: string[];
  tags: string[]; courses: string[]; categories: string[]; collections: string[];
  source_url: string | null; description: string | null; image_url: string | null; cuisine: string | null; category: string | null;
  prep_time: number | null; cook_time: number | null; total_time: number | null; servings: number | null; servings_text: string | null;
  nutrition: Record<string, unknown> | null; is_favourite: boolean; rating: number | null; notes: string | null; photos: string[];
  created_at: string; updated_at: string;
};
export type MealPlanEntry = { id: string; recipe_id: string; date: Day; meal_type: MealType; servings: number; notes: string | null };
export type RecipesData = { recipes: Recipe[]; meal_plan: MealPlanEntry[] };

export type RecipeErrorCode = 'invalid_format' | 'not_found';
export class RecipeError extends Error {
  code: RecipeErrorCode;
  constructor(message: string, code: RecipeErrorCode = 'invalid_format') { super(message); this.code = code; }
}

export const emptyRecipes = (): RecipesData => ({ recipes: [], meal_plan: [] });

const cut = (s: unknown, n: number): string => Array.from(String(s ?? '').trim()).slice(0, n).join('');
const optText = (v: unknown, n: number): string | null => cut(v, n) || null;
const minutes = (v: unknown): number | null => {
  if (v === null || v === undefined || v === '') return null;
  const n = typeof v === 'number' ? v : parseInt(String(v), 10);
  return Number.isFinite(n) && n >= 0 && n <= 100_000 ? Math.trunc(n) : null;
};
/** Trimmed and without repeats, ignoring capital letters ("Quick" and "quick" are the same tag; the first is kept). */
const unique = (items: unknown): string[] => {
  const seen = new Set<string>();
  return (Array.isArray(items) ? items : []).map(i => cut(i, 40)).filter(t => { const k = t.toLowerCase(); if (!t || seen.has(k)) return false; seen.add(k); return true; });
};

// ---- recipes ----

export function cleanIngredient(raw: Partial<Ingredient> & Record<string, unknown>): Ingredient | null {
  const name = cut(raw.name, 120);
  if (!name) return null;
  const out: Ingredient = { name, amount: optText(raw.amount, 20), unit: optText(raw.unit, 20), notes: optText(raw.notes, 120) };
  if (raw.is_heading) out.is_heading = true;
  return out;
}

/** Make a recipe from what was typed or imported. `existing` is the recipe being changed. */
export function cleanRecipe(raw: Record<string, any>, now: string, existing?: Recipe | null): Recipe {
  const base: Recipe = existing ? { ...existing } : {
    id: newId(), name: '', ingredients: [], instructions: [], tags: [], courses: [], categories: [], collections: [], source_url: null,
    description: null, image_url: null, cuisine: null, category: null, prep_time: null, cook_time: null, total_time: null, servings: null,
    servings_text: null, nutrition: null, is_favourite: false, rating: null, notes: null, photos: [], created_at: now, updated_at: now,
  };
  const has = (k: string) => raw[k] !== undefined;
  if (has('name') || !existing) {
    const name = cut(raw.name ?? raw.title, 120);
    if (!name) throw new RecipeError('Give the recipe a name');
    base.name = name;
  }
  if (has('ingredients')) base.ingredients = (raw.ingredients as any[]).map(i => cleanIngredient(i)).filter((i): i is Ingredient => !!i).slice(0, 200);
  if (has('instructions')) base.instructions = (raw.instructions as unknown[]).map(s => cut(s, 2000)).filter(Boolean).slice(0, 100);
  for (const k of ['tags', 'courses', 'categories', 'collections'] as const) if (has(k)) base[k] = unique(raw[k]);
  if (has('photos')) base.photos = (raw.photos as unknown[]).map(p => cut(p, 500)).filter(Boolean).slice(0, 20);
  for (const k of ['source_url', 'image_url'] as const) if (has(k)) base[k] = optText(raw[k], 500);
  for (const k of ['description', 'notes'] as const) if (has(k)) base[k] = optText(raw[k], 4000);
  for (const k of ['cuisine', 'category', 'servings_text'] as const) if (has(k)) base[k] = optText(raw[k], 80);
  for (const k of ['prep_time', 'cook_time', 'total_time'] as const) if (has(k)) base[k] = minutes(raw[k]);
  if (has('servings')) { const s = minutes(raw.servings); base.servings = s && s > 0 ? s : null; }
  if (has('nutrition')) base.nutrition = raw.nutrition && typeof raw.nutrition === 'object' ? raw.nutrition : null;
  if (has('is_favourite')) base.is_favourite = Boolean(raw.is_favourite);
  if (has('rating')) { const r = raw.rating === null || raw.rating === '' ? null : Number(raw.rating); base.rating = r !== null && Number.isInteger(r) && r >= 1 && r <= 5 ? r : null; }
  base.updated_at = now;
  return base;
}

function recipeOf(data: RecipesData, id: string): Recipe {
  const r = data.recipes.find(x => x.id === id);
  if (!r) throw new RecipeError('That recipe is not here any more', 'not_found');
  return r;
}

export function addRecipe(data: RecipesData, raw: Record<string, any>, now: string): Recipe {
  const recipe = cleanRecipe(raw, now);
  data.recipes.push(recipe);
  return recipe;
}

export function updateRecipe(data: RecipesData, id: string, raw: Record<string, any>, now: string): Recipe {
  const old = recipeOf(data, id);
  Object.assign(old, cleanRecipe(raw, now, old));
  return old;
}

/** Delete a recipe and every place it was planned. */
export function deleteRecipe(data: RecipesData, id: string): void {
  recipeOf(data, id);
  data.recipes = data.recipes.filter(r => r.id !== id);
  data.meal_plan = data.meal_plan.filter(e => e.recipe_id !== id);
}

export function toggleFavourite(data: RecipesData, id: string, now: string): Recipe {
  const r = recipeOf(data, id);
  r.is_favourite = !r.is_favourite;
  r.updated_at = now;
  return r;
}

export function setRating(data: RecipesData, id: string, rating: number | null, now: string): Recipe {
  return updateRecipe(data, id, { rating }, now);
}

/** Every tag in use, sorted. */
export const allTags = (data: RecipesData): string[] => [...new Set(data.recipes.flatMap(r => r.tags))].sort((a, b) => a.localeCompare(b));

// ---- finding recipes ----

export type RecipeQuery = { text?: string; tag?: string | null; course?: string | null; favourites?: boolean; minRating?: number; sort?: 'name' | 'newest' | 'rating' | 'quickest' };

const norm = (s: string): string => s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '');

/** Every word typed must be found somewhere in the recipe: its name, tags, courses, categories, cuisine or an ingredient. */
export function recipeMatches(r: Recipe, text: string): boolean {
  const words = norm(text).split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const hay = norm([r.name, r.cuisine ?? '', r.category ?? '', ...r.tags, ...r.courses, ...r.categories, ...r.collections, ...r.ingredients.map(i => i.name)].join(' \n '));
  return words.every(w => hay.includes(w));
}

export function searchRecipes(data: RecipesData, q: RecipeQuery): Recipe[] {
  let list = data.recipes.filter(r => {
    if (q.favourites && !r.is_favourite) return false;
    if (q.minRating && (r.rating ?? 0) < q.minRating) return false;
    if (q.tag && !r.tags.includes(q.tag)) return false;
    if (q.course && !r.courses.includes(q.course)) return false;
    return recipeMatches(r, q.text ?? '');
  });
  const sort = q.sort ?? 'name';
  const time = (r: Recipe) => r.total_time ?? ((r.prep_time ?? 0) + (r.cook_time ?? 0) || 99_999);
  list = [...list].sort((a, b) => {
    if (sort === 'newest') return b.created_at.localeCompare(a.created_at) || a.name.localeCompare(b.name);
    if (sort === 'rating') return (b.rating ?? 0) - (a.rating ?? 0) || a.name.localeCompare(b.name);
    if (sort === 'quickest') return time(a) - time(b) || a.name.localeCompare(b.name);
    return a.name.localeCompare(b.name);
  });
  return list;
}

// ---- amounts, scaling ----

const FRACTIONS: Record<string, number> = { '½': 1 / 2, '⅓': 1 / 3, '⅔': 2 / 3, '¼': 1 / 4, '¾': 3 / 4, '⅛': 1 / 8, '⅜': 3 / 8, '⅝': 5 / 8, '⅞': 7 / 8, '⅕': 1 / 5, '⅖': 2 / 5, '⅗': 3 / 5, '⅘': 4 / 5, '⅙': 1 / 6, '⅚': 5 / 6 };

/** "2", "1.5", "1/2", "1 1/2", "1½" or "½" as a number; null for anything else ("a pinch", "to taste"). */
export function parseAmount(text: string): number | null {
  let t = text.trim().replace(/,(\d{1,2})$/, '.$1');
  if (!t) return null;
  let total = 0;
  const uni = /([½⅓⅔¼¾⅛⅜⅝⅞⅕⅖⅗⅘⅙⅚])$/.exec(t);
  if (uni) { total += FRACTIONS[uni[1]]; t = t.slice(0, -1).trim(); if (!t) return total; }
  const parts = t.split(/\s+/);
  for (const part of parts) {
    const frac = /^(\d+)\/(\d+)$/.exec(part);
    if (frac) { if (+frac[2] === 0) return null; total += +frac[1] / +frac[2]; }
    else if (/^\d+(\.\d+)?$/.test(part)) total += parseFloat(part);
    else return null;
  }
  return total;
}

const NICE: [number, string][] = [[0, ''], [1 / 8, '1/8'], [1 / 4, '1/4'], [1 / 3, '1/3'], [3 / 8, '3/8'], [1 / 2, '1/2'], [5 / 8, '5/8'], [2 / 3, '2/3'], [3 / 4, '3/4'], [7 / 8, '7/8'], [1, '']];

/** 1.5 → "1 1/2", 0.333 → "1/3", 2 → "2", 2.37 → "2.37". */
export function formatAmount(n: number): string {
  if (!Number.isFinite(n) || n < 0) return '';
  const whole = Math.floor(n + 1e-9);
  const rest = n - whole;
  for (const [v, label] of NICE) {
    if (Math.abs(rest - v) < 0.02) {
      const w = v === 1 ? whole + 1 : whole;
      return label && v !== 1 ? (w ? `${w} ${label}` : label) : String(w);
    }
  }
  return String(Math.round(n * 100) / 100);
}

/** Scale an amount text ("2", "1 1/2", "2-3") by a factor; text that is not a number is returned as it was. */
export function scaleAmount(text: string | null | undefined, factor: number): string {
  if (!text) return '';
  if (factor === 1) return text;
  const range = /^(.+?)\s*[-–]\s*(.+)$/.exec(text);
  if (range) {
    const a = parseAmount(range[1]), b = parseAmount(range[2]);
    if (a !== null && b !== null) return `${formatAmount(a * factor)}–${formatAmount(b * factor)}`;
  }
  const n = parseAmount(text);
  return n === null ? text : formatAmount(n * factor);
}

/** One ingredient as a line: "1 1/2 cups flour, sifted", at a scale. Headings are just their name. */
export function ingredientText(i: Ingredient, factor = 1): string {
  if (i.is_heading) return i.name;
  const head = [scaleAmount(i.amount, factor), i.unit].filter(Boolean).join(' ');
  return `${[head, i.name].filter(Boolean).join(' ')}${i.notes ? `, ${i.notes}` : ''}`;
}

export const scaleFactor = (recipe: Pick<Recipe, 'servings'>, servings: number): number => (recipe.servings && servings > 0 ? servings / recipe.servings : 1);

// ---- typing and reading ingredients ----

const UNITS = ['kg', 'g', 'mg', 'lb', 'lbs', 'oz', 'l', 'ml', 'dl', 'cl', 'litre', 'litres', 'liter', 'liters', 'tsp', 'teaspoon', 'teaspoons', 'tbsp', 'tablespoon', 'tablespoons', 'cup', 'cups', 'pinch', 'pinches', 'dash', 'clove', 'cloves', 'can', 'cans', 'tin', 'tins', 'slice', 'slices', 'pack', 'packs', 'packet', 'packets', 'bunch', 'bunches', 'handful', 'sprig', 'sprigs', 'stick', 'sticks', 'jar', 'jars', 'bottle', 'bottles', 'knob'];

const UNI = '½⅓⅔¼¾⅛⅜⅝⅞⅕⅖⅗⅘⅙⅚';
const ONE = `(?:\\d+\\s+\\d+\\/\\d+|\\d+\\/\\d+|\\d+(?:[.,]\\d+)?\\s*[${UNI}]|\\d+(?:[.,]\\d+)?|[${UNI}])`;
const AMOUNT_RE = new RegExp(`^(${ONE}(?:\\s*[-–]\\s*${ONE})?)\\s*(.*)$`);

/** "2 cups flour, sifted" → {amount "2", unit "cups", name "flour", notes "sifted"}. A line ending in ":" is a heading. */
export function parseIngredientLine(line: string): Ingredient | null {
  let t = line.trim().replace(/^[-•*·]\s*/, '');
  if (!t) return null;
  if (/^#+\s*/.test(t) || /:$/.test(t)) return { name: t.replace(/^#+\s*/, '').replace(/:$/, '').trim(), is_heading: true };
  let notes: string | null = null;
  const comma = t.search(/,(?!\d)/);                       // "1,5 kg" is one and a half; "flour, sifted" has a note
  if (comma > 0) { notes = t.slice(comma + 1).trim() || null; t = t.slice(0, comma).trim(); }
  const m = AMOUNT_RE.exec(t);
  if (!m) return { name: t, amount: null, unit: null, notes };
  const amount = m[1].trim();
  let rest = m[2].trim();
  let unit: string | null = null;
  const token = rest.split(/\s+/)[0].replace(/\.$/, '');
  if (token && UNITS.includes(token.toLowerCase())) {
    unit = token;
    rest = rest.slice(rest.indexOf(token) + token.length).replace(/^\.?\s*/, '').replace(/^of\s+/i, '');
  }
  if (!rest) return { name: t, amount: null, unit: null, notes };
  return { name: rest, amount, unit, notes };
}

/** Lines typed one ingredient per line. */
export const parseIngredients = (text: string): Ingredient[] => text.split('\n').map(parseIngredientLine).filter((i): i is Ingredient => !!i);
/** And back, for editing. */
export const ingredientsToText = (items: Ingredient[]): string => items.map(i => (i.is_heading ? `${i.name}:` : ingredientText(i))).join('\n');

/** Steps typed one per line (blank lines and leading numbers ignored). */
export const parseSteps = (text: string): string[] => text.split('\n').map(l => l.trim().replace(/^\d+[.)]\s+/, '')).filter(Boolean);

// ---- meal plan ----

function entryChecks(data: RecipesData, recipeId: string, date: unknown, mealType: unknown, servings: unknown): { date: Day; meal: MealType; servings: number } {
  recipeOf(data, recipeId);
  if (!isValidDay(date)) throw new RecipeError('Not a valid date');
  if (!(MEAL_TYPES as readonly string[]).includes(mealType as string)) throw new RecipeError('Choose breakfast, lunch, dinner, snack or dessert');
  const n = typeof servings === 'number' ? Math.trunc(servings) : parseInt(String(servings ?? 1), 10);
  if (!Number.isFinite(n) || n < 1 || n > 100) throw new RecipeError('Servings must be between 1 and 100');
  return { date, meal: mealType as MealType, servings: n };
}

export function addPlanEntry(data: RecipesData, recipeId: string, date: Day, mealType: string, servings: unknown, notes?: string | null): MealPlanEntry {
  const c = entryChecks(data, recipeId, date, mealType, servings);
  const entry: MealPlanEntry = { id: newId(), recipe_id: recipeId, date: c.date, meal_type: c.meal, servings: c.servings, notes: optText(notes, 200) };
  data.meal_plan.push(entry);
  return entry;
}

export function removePlanEntry(data: RecipesData, entryId: string): void {
  if (!data.meal_plan.some(e => e.id === entryId)) throw new RecipeError('That meal is not on the plan', 'not_found');
  data.meal_plan = data.meal_plan.filter(e => e.id !== entryId);
}

/** Clear the seven days from `weekStart`. Returns how many went. */
export function clearPlanWeek(data: RecipesData, weekStart: Day): number {
  const before = data.meal_plan.length;
  data.meal_plan = data.meal_plan.filter(e => !(diffDays(e.date, weekStart) >= 0 && diffDays(e.date, weekStart) <= 6));
  return before - data.meal_plan.length;
}

export type PlanDay = { day: Day; meals: { entry: MealPlanEntry; recipe: Recipe }[] };

/** The seven days from `weekStart`, each with its meals in the order of the day (breakfast first). */
export function planWeek(data: RecipesData, weekStart: Day): PlanDay[] {
  return Array.from({ length: 7 }, (_, i) => {
    const day = addDays(weekStart, i);
    const meals = data.meal_plan
      .filter(e => e.date === day)
      .map(entry => ({ entry, recipe: data.recipes.find(r => r.id === entry.recipe_id)! }))
      .filter(m => m.recipe)
      .sort((a, b) => MEAL_TYPES.indexOf(a.entry.meal_type) - MEAL_TYPES.indexOf(b.entry.meal_type) || a.recipe.name.localeCompare(b.recipe.name));
    return { day, meals };
  });
}

/** What the meal plan needs from the shops for these days: every ingredient of every planned meal, scaled to the servings planned. */
export function planIngredients(data: RecipesData, weekStart: Day): { ingredient: Ingredient; factor: number }[] {
  const out: { ingredient: Ingredient; factor: number }[] = [];
  for (const d of planWeek(data, weekStart)) for (const m of d.meals) for (const ingredient of m.recipe.ingredients) if (!ingredient.is_heading) out.push({ ingredient, factor: scaleFactor(m.recipe, m.entry.servings) });
  return out;
}
