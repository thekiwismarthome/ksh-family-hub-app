// What the Shopping screens show, worked out from the document. No phone code, so it is tested in Node.
import type { Catalog, Category, Item, ShoppingData } from './shopping-logic.ts';
import { FALLBACK_CATEGORY } from './shopping-logic.ts';

export type Aisle = { category: Category; items: Item[] };
export type ShoppingView = { aisles: Aisle[]; trolley: Item[] };

const OTHER: Category = { id: FALLBACK_CATEGORY, name: 'Other', icon: 'dots-horizontal', color: '#9E9E9E', sort_order: 99 };

/** Items still to buy, grouped by aisle in shop order; ticked items go to the trolley at the bottom. */
export function shoppingView(data: ShoppingData, catalog: Catalog, listId: string): ShoppingView {
  const items = data.items[listId] ?? [];
  const byId = new Map(catalog.categories.map(c => [c.id, c]));
  const aisles = new Map<string, Aisle>();
  for (const item of items.filter(i => !i.checked)) {
    const category = byId.get(item.category_id) ?? (item.category_id === FALLBACK_CATEGORY ? OTHER : byId.get(FALLBACK_CATEGORY) ?? OTHER);
    const aisle = aisles.get(category.id) ?? { category, items: [] };
    aisle.items.push(item);
    aisles.set(category.id, aisle);
  }
  const ordered = [...aisles.values()].sort((a, b) => a.category.sort_order - b.category.sort_order);
  for (const a of ordered) a.items.sort((x, y) => x.created_at.localeCompare(y.created_at) || x.name.localeCompare(y.name));
  const trolley = items.filter(i => i.checked).sort((a, b) => (b.checked_at ?? '').localeCompare(a.checked_at ?? ''));
  return { aisles: ordered, trolley };
}

/** "2 kg", "1", "500 g": the amount as it reads on the list ("ea" is just a count). */
export function amountText(item: Pick<Item, 'quantity' | 'unit'>): string {
  const q = String(item.quantity);
  return item.unit === 'ea' || item.unit === 'units' ? (item.quantity === 1 ? '' : q) : `${q} ${item.unit}`;
}

export const moneyText = (value: number, currency: string): string => {
  const s = value.toFixed(2);
  return currency ? `${s} ${currency}` : s;
};

/** How much one press of − or + changes an amount: 50 at a time for weighed or measured amounts, otherwise one. As in the hub. */
export const quantityStep = (item: Pick<Item, 'quantity' | 'unit'>): number => (['g', 'ml'].includes(item.unit.toLowerCase()) && item.quantity >= 50 ? 50 : 1);
/** Whether pressing − would take the item off the list. */
export const removesItem = (item: Pick<Item, 'quantity' | 'unit'>): boolean => item.quantity <= quantityStep(item);
