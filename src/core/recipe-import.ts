// Reads a recipe out of a web page. Most recipe sites describe their recipe for search engines in a block of JSON
// ("schema.org Recipe"); this finds that block and turns it into the shape the app keeps. No network here: the phone fetches the page.
import { parseIngredientLine, RecipeError } from './recipes-logic.ts';

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', hellip: '…', deg: '°', frac12: '½', frac14: '¼', frac34: '¾' };

export function decodeEntities(s: string): string {
  return s
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d))
    .replace(/&([a-z0-9]+);/gi, (m, name) => ENTITIES[name.toLowerCase()] ?? m);
}

const text = (v: unknown): string => decodeEntities(String(v ?? '').replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();

/** "PT1H30M" → 90, "P0DT45M" → 45, "PT20M" → 20; null when it is not a duration. */
export function isoMinutes(v: unknown): number | null {
  const m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?)?$/i.exec(String(v ?? '').trim());
  if (!m || !String(v).trim().replace(/^P/i, '')) return null;
  const total = (+(m[1] ?? 0)) * 1440 + (+(m[2] ?? 0)) * 60 + (+(m[3] ?? 0)) + Math.round(+(m[4] ?? 0) / 60);
  return total > 0 ? total : null;
}

function* nodes(v: unknown): Generator<any> {
  if (Array.isArray(v)) { for (const x of v) yield* nodes(x); return; }
  if (v && typeof v === 'object') {
    yield v;
    const o = v as Record<string, unknown>;
    if (o['@graph']) yield* nodes(o['@graph']);
  }
}

const isRecipe = (n: any): boolean => { const t = n?.['@type']; return t === 'Recipe' || (Array.isArray(t) && t.includes('Recipe')); };

function findRecipeNode(html: string): any | null {
  const re = /<script[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  for (let m = re.exec(html); m; m = re.exec(html)) {
    let json: unknown;
    try { json = JSON.parse(m[1].trim()); } catch { continue; }
    for (const n of nodes(json)) if (isRecipe(n)) return n;
  }
  return null;
}

const list = (v: unknown): unknown[] => (v === undefined || v === null ? [] : Array.isArray(v) ? v : [v]);

function steps(v: unknown): string[] {
  const out: string[] = [];
  for (const item of list(v)) {
    if (typeof item === 'string') {
      // one string may hold several steps, one per line or paragraph
      for (const line of item.replace(/<br\s*\/?>|<\/p>|<\/li>/gi, '\n').split('\n')) { const t = text(line); if (t) out.push(t); }
    } else if (item && typeof item === 'object') {
      const o = item as Record<string, unknown>;
      if (o.itemListElement) out.push(...steps(o.itemListElement));        // a section of steps
      else if (o.text || o.name) out.push(text(o.text ?? o.name));
    }
  }
  return out.filter(Boolean);
}

function image(v: unknown): string | null {
  for (const x of list(v)) {
    if (typeof x === 'string' && x) return x;
    if (x && typeof x === 'object' && typeof (x as any).url === 'string') return (x as any).url;
  }
  return null;
}

/** The first whole number in "4", "Serves 4-6", ["4", "4 servings"]. */
function servingsOf(v: unknown): { servings: number | null; servings_text: string | null } {
  const first = list(v).map(x => text(x)).find(Boolean) ?? '';
  const n = /\d+/.exec(first);
  return { servings: n ? Math.min(+n[0], 1000) || null : null, servings_text: first || null };
}

const NUTRITION: [string, string][] = [['calories', 'calories'], ['fatContent', 'fat'], ['carbohydrateContent', 'carbohydrates'], ['proteinContent', 'protein'], ['fiberContent', 'fiber'], ['sugarContent', 'sugar'], ['sodiumContent', 'sodium']];

/** Pull the recipe out of a page's HTML. Throws RecipeError when the page has no recipe in it. */
export function parseRecipeHtml(html: string, url: string): Record<string, unknown> {
  const n = findRecipeNode(html);
  if (!n) throw new RecipeError("That page doesn't have a recipe the app can read");
  const name = text(n.name);
  if (!name) throw new RecipeError("That page doesn't have a recipe the app can read");
  const tags = list(n.keywords).flatMap(k => String(k).split(',')).map(text).filter(Boolean);
  const nutrition: Record<string, string> = {};
  if (n.nutrition && typeof n.nutrition === 'object') for (const [from, to] of NUTRITION) if (n.nutrition[from]) nutrition[to] = text(n.nutrition[from]);
  const ingredients = list(n.recipeIngredient).map(i => parseIngredientLine(text(i))).filter(Boolean);
  const total = isoMinutes(n.totalTime);
  return {
    name,
    description: text(n.description) || null,
    image_url: image(n.image),
    source_url: url,
    ingredients,
    instructions: steps(n.recipeInstructions),
    prep_time: isoMinutes(n.prepTime),
    cook_time: isoMinutes(n.cookTime),
    total_time: total ?? ((isoMinutes(n.prepTime) ?? 0) + (isoMinutes(n.cookTime) ?? 0) || null),
    ...servingsOf(n.recipeYield),
    tags: [...new Set(tags)].slice(0, 12),
    courses: list(n.recipeCategory).flatMap(c => String(c).split(',')).map(text).filter(Boolean),
    cuisine: list(n.recipeCuisine).map(text).find(Boolean) ?? null,
    nutrition: Object.keys(nutrition).length ? nutrition : null,
  };
}

/** What was typed or pasted as a web address, made into one the phone can fetch (https only), or null. */
export function normaliseUrl(input: string): string | null {
  let t = input.trim();
  if (!t || /\s/.test(t)) return null;
  if (/^http:\/\//i.test(t)) t = `https://${t.slice(7)}`;
  else if (!/^https:\/\//i.test(t)) t = /^[a-z][a-z0-9+.-]*:/i.test(t) ? '' : `https://${t}`;
  try {
    const u = new URL(t);
    return u.protocol === 'https:' && u.hostname.includes('.') ? u.toString() : null;
  } catch { return null; }
}
