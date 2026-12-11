// The shopping rules: lists, items, the product catalogue and how a name turns into a product.
// Same shapes as the Family Hub integration's shopping store, so the data can be synced later.
import { CATALOG_REGIONS, type RegionData } from './catalog-data.ts';
import { newId } from './chores-logic.ts';

export type ShoppingErrorCode = 'invalid_format' | 'not_found' | 'last_list';

export class ShoppingError extends Error {
  code: ShoppingErrorCode;
  constructor(message: string, code: ShoppingErrorCode = 'invalid_format') { super(message); this.code = code; }
}

export type Category = { id: string; name: string; icon: string; color: string; sort_order: number };
export type Product = {
  id: string; name: string; category_id: string; aliases: string[];
  default_unit: string; default_quantity: number;
  /** What the usual amount (default_quantity) costs, e.g. 4.29 for the 2 L of milk. Items carry the price of ONE unit instead. */
  price: number | null; priority_level: number;
  /** Made by the family (not from the built-in catalogue). */
  custom: boolean;
};
export type ShoppingList = { id: string; name: string; icon: string; active: boolean; created_at: string; updated_at: string };
export type Item = {
  id: string; list_id: string; name: string; category_id: string; product_id: string | null;
  quantity: number; unit: string; note: string | null; checked: boolean; checked_at: string | null;
  price: number | null; estimated_total: number | null; created_at: string; updated_at: string;
  /** A photo of the product and its barcode, when known (as the hub keeps them). */
  image_url?: string | null; barcode?: string | null;
};
/** How often and how lately a product has been added. Kept apart from the catalogue, which never changes. */
export type Usage = { frequency: number; last_used: string };

export type ShoppingData = {
  lists: ShoppingList[];
  items: Record<string, Item[]>;
  /** Products the family made (an item typed in that the catalogue does not know). */
  custom_products: Product[];
  usage: Record<string, Usage>;
  /** What each barcode this phone has scanned turned out to be. */
  barcodes?: Record<string, { name: string; category_id: string; unit: string; price: number | null; image_url: string | null; product_id: string | null }>;
};

export const emptyShopping = (): ShoppingData => ({ lists: [], items: {}, custom_products: [], usage: {} });

export const UNITS = ['ea', 'kg', 'g', 'L', 'mL', 'pack', 'loaf', 'bottle', 'can', 'box', 'roll', 'bar'] as const;
export const FALLBACK_CATEGORY = 'other';

// ---- the catalogue ----

export type Catalog = { region: string; currency: string; categories: Category[]; products: Product[] };

export const REGIONS = Object.keys(CATALOG_REGIONS);

const catalogCache = new Map<string, Catalog>();

/** The built-in catalogue for a region (NZ if the region is not one of ours). */
export function catalogFor(region: string): Catalog {
  const code = CATALOG_REGIONS[region.toUpperCase()] ? region.toUpperCase() : 'NZ';
  let c = catalogCache.get(code);
  if (!c) {
    const r: RegionData = CATALOG_REGIONS[code];
    c = {
      region: code,
      currency: r.currency,
      categories: r.categories.map(([id, name, icon, color, sort_order]) => ({ id, name, icon, color, sort_order })).sort((a, b) => a.sort_order - b.sort_order),
      products: r.products.map(([id, name, category_id, default_unit, default_quantity, price, priority_level, aliases]) => ({ id, name, category_id, aliases, default_unit, default_quantity, price, priority_level, custom: false })),
    };
    catalogCache.set(code, c);
  }
  return c;
}

const norm = (s: string): string => s.toLowerCase().replace(/\s+/g, ' ').trim();

/** Every product the family can pick: the catalogue plus what they made themselves. */
export function allProducts(data: ShoppingData, catalog: Catalog): Product[] {
  return [...catalog.products, ...data.custom_products];
}

function scoreProduct(q: string, p: Product): number {
  const name = norm(p.name);
  const aliases = p.aliases.map(norm);
  if (q === name) return 100;
  if (aliases.includes(q)) return 95;
  if (name.includes(q)) return 90;
  if (aliases.some(a => a.includes(q))) return 85;
  // a close spelling: compare with the name, the aliases, and each word of them
  const bits = [name, ...aliases].flatMap(s => [s, ...s.split(/[^\p{L}\p{N}]+/u).filter(w => w.length > 2)]);
  return Math.max(...bits.map(b => similarity(q, b)));
}

/** 0–100: how alike two short strings are (edit distance against the longer one). */
export function similarity(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 100;
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let diag = prev[0];
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const up = prev[j];
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1));
      diag = up;
    }
  }
  return Math.round((1 - prev[b.length] / Math.max(a.length, b.length)) * 100);
}

/** Products matching what was typed: exact name, then an alias, then part of a name or alias, then a close spelling. */
export function searchProducts(data: ShoppingData, catalog: Catalog, query: string, limit = 8, minScore = 70): Product[] {
  const q = norm(query);
  if (!q) return [];
  return allProducts(data, catalog)
    .map(p => ({ p, score: scoreProduct(q, p), freq: data.usage[p.id]?.frequency ?? 0 }))
    .filter(x => x.score >= minScore)
    .sort((a, b) => b.score - a.score || b.freq - a.freq || b.p.priority_level - a.p.priority_level || a.p.name.localeCompare(b.p.name))
    .slice(0, limit)
    .map(x => x.p);
}

/** The product a typed name means, if it means one exactly (its name or an alias). */
export function exactProduct(data: ShoppingData, catalog: Catalog, name: string): Product | null {
  const q = norm(name);
  if (!q) return null;
  const all = allProducts(data, catalog);
  return all.find(p => norm(p.name) === q) ?? all.find(p => p.aliases.some(a => norm(a) === q)) ?? null;
}

/** What to offer before anything is typed: what the family buys most, then the staples. Nothing already on the list. */
export function suggestions(data: ShoppingData, catalog: Catalog, listId: string, limit = 12): Product[] {
  const onList = new Set((data.items[listId] ?? []).filter(i => !i.checked).map(i => i.product_id ?? norm(i.name)));
  const onListNames = new Set((data.items[listId] ?? []).filter(i => !i.checked).map(i => norm(i.name)));
  return allProducts(data, catalog)
    .filter(p => !onList.has(p.id) && !onListNames.has(norm(p.name)))
    .map(p => ({ p, freq: data.usage[p.id]?.frequency ?? 0, last: data.usage[p.id]?.last_used ?? '' }))
    .sort((a, b) => b.freq - a.freq || (a.last < b.last ? 1 : a.last > b.last ? -1 : 0) || b.p.priority_level - a.p.priority_level || a.p.name.localeCompare(b.p.name))
    .slice(0, limit)
    .map(x => x.p);
}

// ---- lists ----

const text = (v: unknown, max: number): string => Array.from(String(v ?? '').trim()).slice(0, max).join('');

function listOf(data: ShoppingData, listId: string): ShoppingList {
  const l = data.lists.find(x => x.id === listId);
  if (!l) throw new ShoppingError('That list is not here any more', 'not_found');
  return l;
}

/** There is always at least one list to add to. */
export function ensureList(data: ShoppingData, now: string): ShoppingList {
  const active = data.lists.find(l => l.active) ?? data.lists[0];
  if (active) { if (!active.active) active.active = true; return active; }
  return createList(data, { name: 'Shopping', icon: '🛒' }, now);
}

export function createList(data: ShoppingData, raw: { name: unknown; icon?: unknown }, now: string): ShoppingList {
  const name = text(raw.name, 60);
  if (!name) throw new ShoppingError('Give the list a name');
  const list: ShoppingList = { id: newId(), name, icon: text(raw.icon, 8) || '🛒', active: data.lists.length === 0, created_at: now, updated_at: now };
  data.lists.push(list);
  data.items[list.id] = [];
  return list;
}

export function updateList(data: ShoppingData, listId: string, raw: { name?: unknown; icon?: unknown }, now: string): ShoppingList {
  const list = listOf(data, listId);
  if (raw.name !== undefined) {
    const name = text(raw.name, 60);
    if (!name) throw new ShoppingError('Give the list a name');
    list.name = name;
  }
  if (raw.icon !== undefined) list.icon = text(raw.icon, 8) || '🛒';
  list.updated_at = now;
  return list;
}

export function setActiveList(data: ShoppingData, listId: string): void {
  listOf(data, listId);
  for (const l of data.lists) l.active = l.id === listId;
}

export function deleteList(data: ShoppingData, listId: string): void {
  listOf(data, listId);
  if (data.lists.length === 1) throw new ShoppingError('Keep at least one list', 'last_list');
  const wasActive = data.lists.find(l => l.id === listId)!.active;
  data.lists = data.lists.filter(l => l.id !== listId);
  delete data.items[listId];
  if (wasActive) data.lists[0].active = true;
}

// ---- items ----

export type NewItem = {
  name: string; quantity?: unknown; unit?: unknown; note?: unknown; price?: unknown;
  /** A catalogue (or family) product this item is. Its aisle, unit, amount and price are used unless given. */
  productId?: string | null; categoryId?: string;
  imageUrl?: string | null; barcode?: string | null;
};

const positive = (v: unknown, fallback: number): number => {
  const n = typeof v === 'number' ? v : parseFloat(String(v ?? '').replace(',', '.'));
  return Number.isFinite(n) && n > 0 ? Math.round(n * 1000) / 1000 : fallback;
};
const money = (v: unknown): number | null => {
  if (v === null || v === undefined || String(v).trim() === '') return null;
  const n = typeof v === 'number' ? v : parseFloat(String(v).replace(',', '.'));
  if (!Number.isFinite(n) || n < 0) throw new ShoppingError('The price must be a number');
  return Math.round(n * 100) / 100;
};
/** The price of one unit (one litre, one egg) from the price of the usual amount. */
export const unitPrice = (p: Pick<Product, 'price' | 'default_quantity'>): number | null =>
  p.price === null ? null : Math.round((p.price / (p.default_quantity || 1)) * 1e6) / 1e6;

/** Units that can be swapped for each other, with how big each is in the family's smallest unit. */
const SIZE: Record<string, ['mass' | 'volume', number]> = { g: ['mass', 1], kg: ['mass', 1000], mL: ['volume', 1], L: ['volume', 1000] };

/**
 * What one `unit` of this product costs. The catalogue prices per its own unit (per litre), so 150 mL costs a thousandth of a
 * litre each; a unit that cannot be turned into the product's own (cups, packs) gets no price rather than a wrong one.
 */
export function priceInUnit(p: Pick<Product, 'price' | 'default_quantity' | 'default_unit'>, unit: string): number | null {
  const base = unitPrice(p);
  if (base === null) return null;
  if (unit === p.default_unit) return base;
  const from = SIZE[p.default_unit], to = SIZE[unit];
  if (!from || !to || from[0] !== to[0]) return null;
  return Math.round(base * (to[1] / from[1]) * 1e6) / 1e6;
}
const totalOf = (quantity: number, price: number | null): number | null => (price === null ? null : Math.round(quantity * price * 100) / 100);

function itemOf(data: ShoppingData, itemId: string): Item {
  for (const items of Object.values(data.items)) { const i = items.find(x => x.id === itemId); if (i) return i; }
  throw new ShoppingError('That item is not here any more', 'not_found');
}

function bumpUsage(data: ShoppingData, productId: string, now: string): void {
  const u = data.usage[productId] ?? { frequency: 0, last_used: now };
  data.usage[productId] = { frequency: u.frequency + 1, last_used: now };
}

export type AddResult = { item: Item; merged: boolean };

/**
 * Put something on a list. A name the catalogue knows takes its aisle, unit, amount and price from it;
 * a name it does not know is remembered as the family's own product, so it is offered next time.
 * Adding what is already waiting on the list (same name, same unit) adds to its amount instead of repeating it.
 */
export function addItem(data: ShoppingData, catalog: Catalog, listId: string, raw: NewItem, now: string): AddResult {
  listOf(data, listId);
  const name = text(raw.name, 80);
  if (!name) throw new ShoppingError('Type what to buy');

  let product: Product | null = null;
  if (raw.productId) product = allProducts(data, catalog).find(p => p.id === raw.productId) ?? null;
  if (!product) product = exactProduct(data, catalog, name);

  const categories = new Set(catalog.categories.map(c => c.id));
  const asked = raw.categoryId && categories.has(raw.categoryId) ? raw.categoryId : null;
  const category_id = asked ?? product?.category_id ?? FALLBACK_CATEGORY;
  const unit = text(raw.unit, 12) || product?.default_unit || 'ea';
  const quantity = positive(raw.quantity, product?.default_quantity ?? 1);
  const price = raw.price === undefined ? (product ? priceInUnit(product, unit) : null) : money(raw.price);
  const itemName = product && norm(product.name) === norm(name) ? product.name : name;

  const items = (data.items[listId] ??= []);
  const same = items.find(i => !i.checked && norm(i.name) === norm(itemName) && i.unit === unit);
  if (same) {
    same.quantity = Math.round((same.quantity + quantity) * 1000) / 1000;
    same.estimated_total = totalOf(same.quantity, same.price);
    same.updated_at = now;
    if (product) bumpUsage(data, product.id, now);
    return { item: same, merged: true };
  }

  // something typed in that nothing knows: keep it so it is offered again
  if (!product) {
    product = { id: newId(), name: itemName, category_id, aliases: [], default_unit: unit, default_quantity: quantity, price: price === null ? null : Math.round(price * quantity * 100) / 100, priority_level: 0, custom: true };
    data.custom_products.push(product);
  }
  bumpUsage(data, product.id, now);

  const item: Item = {
    id: newId(), list_id: listId, name: itemName, category_id, product_id: product.id, quantity, unit,
    note: text(raw.note, 200) || null, checked: false, checked_at: null,
    price, estimated_total: totalOf(quantity, price), created_at: now, updated_at: now,
    ...(raw.imageUrl ? { image_url: text(raw.imageUrl, 500) } : {}), ...(raw.barcode ? { barcode: text(raw.barcode, 20) } : {}),
  };
  items.push(item);
  return { item, merged: false };
}

export type ItemPatch = { name?: unknown; quantity?: unknown; unit?: unknown; note?: unknown; price?: unknown; categoryId?: string };

export function updateItem(data: ShoppingData, catalog: Catalog, itemId: string, patch: ItemPatch, now: string): Item {
  const item = itemOf(data, itemId);
  if (patch.name !== undefined) {
    const name = text(patch.name, 80);
    if (!name) throw new ShoppingError('Type what to buy');
    item.name = name;
  }
  if (patch.quantity !== undefined) item.quantity = positive(patch.quantity, item.quantity);
  if (patch.unit !== undefined) item.unit = text(patch.unit, 12) || item.unit;
  if (patch.note !== undefined) item.note = text(patch.note, 200) || null;
  if (patch.price !== undefined) item.price = money(patch.price);
  if (patch.categoryId !== undefined) {
    if (!catalog.categories.some(c => c.id === patch.categoryId)) throw new ShoppingError('That aisle is not known');
    item.category_id = patch.categoryId;
    // teach the family's own product where it lives, so the next one lands in the right aisle
    const own = data.custom_products.find(p => p.id === item.product_id);
    if (own) own.category_id = patch.categoryId;
  }
  item.estimated_total = totalOf(item.quantity, item.price);
  item.updated_at = now;
  return item;
}

export function checkItem(data: ShoppingData, itemId: string, checked: boolean, now: string): Item {
  const item = itemOf(data, itemId);
  item.checked = checked;
  item.checked_at = checked ? now : null;
  item.updated_at = now;
  return item;
}

export function deleteItem(data: ShoppingData, itemId: string): void {
  itemOf(data, itemId);
  for (const [listId, items] of Object.entries(data.items)) data.items[listId] = items.filter(i => i.id !== itemId);
}

/** Tick or untick everything on a list. Returns how many changed. */
export function checkAll(data: ShoppingData, listId: string, checked: boolean, now: string): number {
  listOf(data, listId);
  let n = 0;
  for (const i of data.items[listId] ?? []) {
    if (i.checked === checked) continue;
    i.checked = checked; i.checked_at = checked ? now : null; i.updated_at = now; n++;
  }
  return n;
}

/** Take the ticked items off the list (the shop is done). Returns how many went. */
export function clearChecked(data: ShoppingData, listId: string): number {
  listOf(data, listId);
  const before = (data.items[listId] ?? []).length;
  data.items[listId] = (data.items[listId] ?? []).filter(i => !i.checked);
  return before - data.items[listId].length;
}

export type Totals = { total: number; count: number; unpriced: number; trolley: number; left: number };

/** What the shop should cost: the items still to buy that have a price. Also what is ticked and what is left. */
export function listTotals(data: ShoppingData, listId: string): Totals {
  const items = data.items[listId] ?? [];
  let total = 0, count = 0, unpriced = 0;
  for (const i of items) {
    if (i.checked) continue;
    if (i.price === null) { unpriced++; continue; }
    total += i.quantity * i.price;
    count++;
  }
  return { total: Math.round(total * 100) / 100, count, unpriced, trolley: items.filter(i => i.checked).length, left: items.filter(i => !i.checked).length };
}

/** Keep the document tidy: forget usage of products that no longer exist. */
export function tidy(data: ShoppingData, catalog: Catalog): void {
  const known = new Set(allProducts(data, catalog).map(p => p.id));
  for (const id of Object.keys(data.usage)) if (!known.has(id)) delete data.usage[id];
}
