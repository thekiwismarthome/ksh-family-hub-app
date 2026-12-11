// How the Shopping page arranges and colours things, the same way the hub does it in Home Assistant
// (modules/shopping, its "compact" design). No phone code, so it is tested in Node.
import { allProducts, suggestions, type Catalog, type Category, type Item, type Product, type ShoppingData } from './shopping-logic.ts';
import { PRODUCT_EMOJI, PRODUCT_ICON_MAP, PRODUCT_ICONS } from './product-pictures.generated.ts';

export type ViewMode = 'list' | 'tile';
export type SortMode = 'category' | 'alphabetical';
/** What this phone likes to see. The same choices as the hub's "…" menu. */
export type ShoppingPrefs = { view: ViewMode; sort: SortMode; showPrice: boolean; showRecent: boolean; keepAwake: boolean; columns: 'auto' | 2 | 3 | 4 | 5 | 6 };
export const DEFAULT_PREFS: ShoppingPrefs = { view: 'list', sort: 'category', showPrice: true, showRecent: true, keepAwake: false, columns: 'auto' };

export function parsePrefs(raw: string | null): ShoppingPrefs {
  let v: any = {};
  try { v = JSON.parse(raw ?? '{}') ?? {}; } catch { /* keep the defaults */ }
  const columns = [2, 3, 4, 5, 6].includes(v.columns) ? v.columns : 'auto';
  return {
    view: v.view === 'tile' ? 'tile' : 'list',
    sort: v.sort === 'alphabetical' ? 'alphabetical' : 'category',
    showPrice: v.showPrice !== false,
    showRecent: v.showRecent !== false,
    keepAwake: v.keepAwake === true,
    columns,
  };
}

/** Tiles across, for a space this wide. */
export function tileColumns(width: number, setting: ShoppingPrefs['columns']): number {
  if (setting !== 'auto') return setting;
  return Math.max(3, Math.min(8, Math.floor((width + 8) / 125)));
}

// ---- colours -----------------------------------------------------------------------------------------------------

const DARK: Record<string, string> = {
  produce: '#5BD6A4', dairy: '#6CB6FF', meat: '#FF7A7A', bakery: '#FFB454', pantry: '#C79BFF', frozen: '#5CCBDC', beverages: '#A89BFF',
  snacks: '#E3D25A', household: '#5CCBDC', health: '#7FE0A0', pet: '#C9A48E', baby: '#FF8FB8', other: '#9AA3B2', recent: '#9AA3B2',
};
const LIGHT: Record<string, string> = {
  produce: '#0F7B5A', dairy: '#2A5DA8', meat: '#A32B2B', bakery: '#9A5A0B', pantry: '#6A3FA8', frozen: '#1C6E8C', beverages: '#5B4BB0',
  snacks: '#8A6A0B', household: '#0E6B7A', health: '#2E7D4F', pet: '#7A5A48', baby: '#B03A6E', other: '#5A6B64', recent: '#5A6B64',
};
export const categoryColour = (id: string, dark: boolean, fallback?: string): string => (dark ? DARK : LIGHT)[id] ?? fallback ?? (dark ? DARK : LIGHT).other;

/** The coloured squares of the lists on the Lists tab, in turn. */
export const LIST_COLOURS = {
  dark: ['#6E80F0', '#3FB88A', '#E09A3A', '#A87BE8', '#3CB0C4', '#E05A5A'],
  light: ['#0F7B5A', '#2A5DA8', '#9A5A0B', '#6A3FA8', '#0E6B7A', '#A32B2B'],
};

// ---- pictures ----------------------------------------------------------------------------------------------------

const CATEGORY_EMOJI: Record<string, string> = {
  produce: '🥬', dairy: '🥛', meat: '🥩', bakery: '🍞', pantry: '🥫', frozen: '🧊', beverages: '🥤', snacks: '🍿',
  household: '🧹', health: '💊', pet: '🐾', baby: '👶', other: '📦',
};

export type Picture = { kind: 'photo' | 'icon'; uri: string } | { kind: 'emoji'; text: string };

/** The picture for something on a list: its own photo, else the hub's drawn icon for the name, else an emoji. */
export function pictureFor(name: string, categoryId: string, photo?: string | null): Picture {
  if (photo) return { kind: 'photo', uri: photo };
  const lower = name.toLowerCase();
  const icon = PRODUCT_ICON_MAP.find(([word, key]) => lower.includes(word) && PRODUCT_ICONS[key]);
  if (icon) return { kind: 'icon', uri: PRODUCT_ICONS[icon[1]] };
  return { kind: 'emoji', text: PRODUCT_EMOJI.find(([word]) => lower.includes(word))?.[1] ?? CATEGORY_EMOJI[categoryId] ?? '📦' };
}

// ---- money -------------------------------------------------------------------------------------------------------

const SYMBOLS: Record<string, string> = { NZD: '$', AUD: '$', USD: '$', CAD: '$', GBP: '£', EUR: '€' };
export const price = (value: number, currency: string): string => `${SYMBOLS[currency] ?? (currency ? `${currency} ` : '$')}${value.toFixed(2)}`;

// ---- what is on the page -----------------------------------------------------------------------------------------

export type Section = { id: string; name: string | null; color: string; items: Item[] };

const OTHER: Category = { id: 'other', name: 'Other', icon: 'dots-horizontal', color: '#9E9E9E', sort_order: 99 };
const byAdded = (a: Item, b: Item) => a.created_at.localeCompare(b.created_at) || a.name.localeCompare(b.name);

/**
 * The list in sections. The list view keeps ticked items in their aisle, after the others, so a wrong tap is easy to
 * undo; tiles show only what is still to buy (a ticked one moves to "Recently used").
 */
export function sections(data: ShoppingData, catalog: Catalog, listId: string, view: ViewMode, sort: SortMode, dark: boolean): Section[] {
  const items = (data.items[listId] ?? []).filter(i => view === 'list' || !i.checked);
  const order = (a: Item, b: Item) => Number(a.checked) - Number(b.checked) || (sort === 'alphabetical' ? a.name.localeCompare(b.name) : byAdded(a, b));
  if (sort === 'alphabetical') {
    return items.length ? [{ id: '_alpha', name: null, color: categoryColour('other', dark), items: [...items].sort(order) }] : [];
  }
  const known = new Map(catalog.categories.map(c => [c.id, c]));
  const out = new Map<string, Section & { rank: number }>();
  for (const item of items) {
    const category = known.get(item.category_id) ?? known.get('other') ?? OTHER;
    const section = out.get(category.id) ?? { id: category.id, name: category.name, color: categoryColour(category.id, dark, category.color), items: [], rank: category.sort_order };
    section.items.push(item);
    out.set(category.id, section);
  }
  return [...out.values()].sort((a, b) => a.rank - b.rank).map(({ rank: _rank, ...s }) => ({ ...s, items: s.items.sort(order) }));
}

/** "Recently used": what was bought lately and is not waiting on the list, topped up with things often bought. */
export function recentProducts(data: ShoppingData, catalog: Catalog, listId: string, limit = 8): Product[] {
  const waiting = (data.items[listId] ?? []).filter(i => !i.checked);
  const ids = new Set(waiting.map(i => i.product_id));
  const names = new Set(waiting.map(i => i.name.toLowerCase()));
  const free = (p: Product) => !ids.has(p.id) && !names.has(p.name.toLowerCase());
  const used = allProducts(data, catalog)
    .filter(p => data.usage[p.id] && free(p))
    .sort((a, b) => data.usage[b.id].last_used.localeCompare(data.usage[a.id].last_used))
    .slice(0, limit);
  if (used.length >= limit) return used;
  const have = new Set(used.map(p => p.id));
  return [...used, ...suggestions(data, catalog, listId, limit * 2).filter(p => !have.has(p.id))].slice(0, limit);
}
