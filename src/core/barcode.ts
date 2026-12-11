// What a scanned barcode means, in the same order as the hub: one we have seen before, one Home Assistant knows,
// else what the free Open Food Facts database says. No phone code: the asking is passed in, so it is tested in Node.
import { allProducts, type Catalog, type Product, type ShoppingData } from './shopping-logic.ts';

export type Scanned = {
  name: string; category_id: string; unit: string; price: number | null; image_url: string | null;
  /** A product already known (catalogue or family), if the barcode is one. */
  product_id: string | null;
};

/** The digits of a shop barcode (EAN, UPC), or null if what was read is not one. */
export function cleanBarcode(raw: string): string | null {
  const digits = raw.replace(/\s+/g, '');
  return /^\d{6,14}$/.test(digits) ? digits : null;
}

/** Open Food Facts' category words → our aisles (the hub's own table). */
export function aisleFor(tags: unknown): string {
  const t = Array.isArray(tags) ? tags.map(s => String(s).replace(/^[a-z]{2}:/, '').toLowerCase()) : [];
  const has = (re: RegExp) => t.some(s => re.test(s));
  if (has(/dairy|milk|cheese|yogurt|butter|cream/)) return 'dairy';
  if (has(/meat|beef|chicken|pork|fish|seafood|poultry|lamb/)) return 'meat';
  if (has(/bread|bakery|pastry|cake|biscuit|croissant/)) return 'bakery';
  if (has(/frozen/)) return 'frozen';
  if (has(/beverage|drink|juice|water|soda|coffee|tea|alcohol|beer|wine/)) return 'beverages';
  if (has(/snack|chip|crisp|chocolate|candy|confection|sweet/)) return 'snacks';
  if (has(/vegetable|fruit|produce|fresh/)) return 'produce';
  if (has(/baby|infant|toddler/)) return 'baby';
  if (has(/\bpet\b/)) return 'pet';
  if (has(/health|beauty|cosmetic|medicine|supplement/)) return 'health';
  if (has(/household|cleaning|laundry/)) return 'household';
  return 'pantry';
}

/** The answer of Open Food Facts for one barcode ({ status, product }), or null if it has no named product. */
export function fromOpenFoodFacts(answer: any): Scanned | null {
  const p = answer?.status === 1 ? answer.product : null;
  const name = String(p?.product_name ?? '').trim().slice(0, 80);
  if (!name) return null;
  const image = String(p.image_front_url || p.image_url || '');
  return { name, category_id: aisleFor(p.categories_tags), unit: 'ea', price: null, image_url: image.startsWith('https://') ? image : null, product_id: null };
}

/** A product we already have whose name contains the scanned name, or the other way round. */
export function matchByName(data: ShoppingData, catalog: Catalog, name: string): Product | null {
  const q = name.toLowerCase().trim();
  if (q.length < 3) return null;
  const all = allProducts(data, catalog);
  return all.find(p => p.name.toLowerCase() === q) ?? all.find(p => p.name.length >= 4 && q.includes(p.name.toLowerCase())) ?? null;
}

const ofProduct = (p: any): Scanned => ({
  name: String(p.name), category_id: p.category_id || 'other', unit: p.default_unit || 'ea',
  price: typeof p.price === 'number' ? p.price : null, image_url: p.image_url || null, product_id: null,
});

export type Lookups = {
  /** Ask Home Assistant (null when not connected). */
  ha(type: string, payload: Record<string, unknown>): Promise<any | null>;
  /** Ask Open Food Facts directly (null when it cannot be reached). */
  off(barcode: string): Promise<any | null>;
};

export type LookupResult =
  | { found: 'known'; item: Scanned }       // seen before, or Home Assistant's own product: add it straight away
  | { found: 'online'; item: Scanned }      // from Open Food Facts: let the person check it first
  | { found: 'nothing' };

export async function lookUpBarcode(data: ShoppingData, barcode: string, ask: Lookups): Promise<LookupResult> {
  const mine = data.barcodes?.[barcode];
  if (mine) return { found: 'known', item: mine };
  const ha = await ask.ha('ksh_shopping/products/search_by_barcode', { barcode });
  if (ha?.product?.name) return { found: 'known', item: ofProduct(ha.product) };
  const answer = (await ask.ha('ksh_shopping/openfoodfacts/fetch', { barcode })) ?? (await ask.off(barcode));
  const online = fromOpenFoodFacts(answer);
  return online ? { found: 'online', item: online } : { found: 'nothing' };
}
