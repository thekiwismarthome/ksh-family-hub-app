// Turns a recipe's ingredients into things to buy, and puts them on a shopping list.
import { addItem, type Catalog, type NewItem, type ShoppingData } from './shopping-logic.ts';
import { parseAmount, scaleAmount, type Ingredient } from './recipes-logic.ts';

/** Units a shopping list counts in; the rest of the kitchen's units (cups, spoons) go in the note instead. */
const SHOP_UNITS: Record<string, string> = { g: 'g', kg: 'kg', ml: 'mL', l: 'L', litre: 'L', litres: 'L', liter: 'L', liters: 'L' };

/** "2 cups flour" → buy flour, note "2 cups"; "500 g mince" → 500 g mince; "3 eggs" → 3 eggs. */
export function ingredientToItem(i: Ingredient, factor = 1): NewItem {
  const amount = scaleAmount(i.amount, factor);
  const first = amount ? parseAmount(amount.split(/[–-]/)[0]) : null;
  const unit = i.unit ? SHOP_UNITS[i.unit.toLowerCase()] : undefined;
  const item: NewItem = { name: i.name };
  if (first !== null && first > 0 && (unit || !i.unit)) {
    item.quantity = first;
    item.unit = unit ?? 'ea';
  } else if (amount || i.unit) {
    item.note = [amount, i.unit].filter(Boolean).join(' ');
  }
  return item;
}

/** Add ingredients to a list. Ones already waiting there are added to, not repeated. Returns how many lines it touched. */
export function addIngredientsToList(data: ShoppingData, catalog: Catalog, listId: string, items: { ingredient: Ingredient; factor: number }[], now: string): number {
  let n = 0;
  for (const { ingredient, factor } of items) {
    if (ingredient.is_heading) continue;
    addItem(data, catalog, listId, ingredientToItem(ingredient, factor), now);
    n++;
  }
  return n;
}
