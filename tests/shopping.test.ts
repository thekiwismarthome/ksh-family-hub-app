import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readyDb } from './helpers.ts';
import { ShoppingStore } from '../src/core/shopping-store.ts';
import * as S from '../src/core/shopping-logic.ts';
import { shoppingView, amountText } from '../src/core/shopping-view.ts';
import { setIdGenerator } from '../src/core/chores-logic.ts';
import { getSetting } from '../src/core/settings.ts';
import { loadSettings, setSetting } from '../src/core/settings.ts';

const NOW = '2026-11-25T08:00:00.000Z';
const LATER = '2026-11-25T09:00:00.000Z';
const nz = S.catalogFor('NZ');

let n = 0;
const fresh = () => { n = 0; setIdGenerator(() => `id${++n}`); const d = S.emptyShopping(); S.ensureList(d, NOW); return d; };

test('there is always a list, and the first is the active one', () => {
  const d = fresh();
  assert.equal(d.lists.length, 1);
  assert.equal(d.lists[0].active, true);
  assert.equal(S.ensureList(d, NOW), d.lists[0]);
  const second = S.createList(d, { name: ' Hardware ', icon: '🔨' }, NOW);
  assert.equal(second.name, 'Hardware');
  assert.equal(second.active, false);
  S.setActiveList(d, second.id);
  assert.deepEqual(d.lists.map(l => l.active), [false, true]);
  assert.throws(() => S.createList(d, { name: '  ' }, NOW), (e: S.ShoppingError) => /name/.test(e.message));
});

test('the last list cannot be deleted; deleting the active one makes another active', () => {
  const d = fresh();
  const only = d.lists[0];
  assert.throws(() => S.deleteList(d, only.id), (e: S.ShoppingError) => e.code === 'last_list');
  const second = S.createList(d, { name: 'Two' }, NOW);
  S.deleteList(d, only.id);
  assert.deepEqual(d.lists.map(l => [l.id, l.active]), [[second.id, true]]);
  assert.equal(d.items[only.id], undefined);
  assert.throws(() => S.deleteList(d, 'nope'), (e: S.ShoppingError) => e.code === 'not_found');
});

test('a name the catalogue knows takes its aisle, unit, amount and price', () => {
  const d = fresh();
  const { item } = S.addItem(d, nz, d.lists[0].id, { name: 'milk - trim' }, NOW);
  assert.equal(item.name, 'Milk - Trim');
  assert.equal(item.category_id, 'dairy');
  assert.equal(item.unit, 'L');
  assert.equal(item.quantity, 2);
  // 3.99 is the price of the usual 2 L, so one litre is 1.995 and the 2 L come to 3.99 (not 7.98)
  assert.equal(item.price, 1.995);
  assert.equal(item.estimated_total, 3.99);
  assert.equal(d.usage[item.product_id!].frequency, 1);
  assert.equal(d.custom_products.length, 0);
});

test('a price follows the unit chosen: 150 mL of a per-litre product costs a fraction, and units that cannot be converted get no price', () => {
  const d = fresh();
  const list = d.lists[0].id;
  const litre = S.addItem(d, nz, list, { name: 'Milk - Whole', quantity: 2, unit: 'L' }, NOW).item;
  assert.equal(litre.estimated_total, 4.29);
  const small = S.addItem(d, nz, list, { name: 'Milk - Whole', quantity: 150, unit: 'mL' }, NOW).item;
  assert.equal(small.unit, 'mL');
  assert.equal(small.price, 0.002145);
  assert.equal(small.estimated_total, 0.32, '150 mL is 0.32, not 150 times the price of a litre');
  const cups = S.addItem(d, nz, list, { name: 'Milk - Whole', quantity: 2, unit: 'cup' }, NOW).item;
  assert.equal(cups.price, null);
  assert.equal(cups.estimated_total, null);
  // grams of a per-kilo product
  const mince = S.addItem(d, nz, list, { name: 'Beef Mince', quantity: 500, unit: 'g' }, NOW).item;
  const kilo = S.exactProduct(d, nz, 'Beef Mince')!;
  assert.equal(mince.estimated_total, Math.round(S.unitPrice(kilo)! * 0.5 * 100) / 100);
  assert.equal(S.priceInUnit({ price: 10, default_quantity: 1, default_unit: 'ea' }, 'kg'), null);
  assert.equal(S.priceInUnit({ price: null, default_quantity: 1, default_unit: 'kg' }, 'kg'), null);
});

test('an alias finds the product too', () => {
  const d = fresh();
  const { item } = S.addItem(d, nz, d.lists[0].id, { name: 'skim milk' }, NOW);
  assert.equal(item.product_id, 'prod_milk_trim');
});

test('something unknown goes to Other, is remembered, and is offered next time', () => {
  const d = fresh();
  const list = d.lists[0].id;
  const { item } = S.addItem(d, nz, list, { name: 'Gluten free wraps', quantity: '2', unit: 'pack' }, NOW);
  assert.equal(item.category_id, 'other');
  assert.equal(item.quantity, 2);
  assert.equal(d.custom_products.length, 1);
  assert.equal(d.custom_products[0].custom, true);
  S.clearChecked(d, list);
  assert.equal(S.searchProducts(d, nz, 'gluten free')[0].id, d.custom_products[0].id);
});

test('typing the aisle for an unknown item teaches the next one', () => {
  const d = fresh();
  const list = d.lists[0].id;
  const { item } = S.addItem(d, nz, list, { name: 'Kombucha', categoryId: 'beverages' }, NOW);
  assert.equal(item.category_id, 'beverages');
  S.updateItem(d, nz, item.id, { categoryId: 'pantry' }, NOW);
  assert.equal(d.custom_products[0].category_id, 'pantry');
  assert.throws(() => S.updateItem(d, nz, item.id, { categoryId: 'moon' }, NOW), (e: S.ShoppingError) => /aisle/.test(e.message));
});

test('adding what is already on the list adds to it instead of repeating it', () => {
  const d = fresh();
  const list = d.lists[0].id;
  const a = S.addItem(d, nz, list, { name: 'Bananas', quantity: 1 }, NOW);
  const b = S.addItem(d, nz, list, { name: 'bananas', quantity: 2 }, LATER);
  assert.equal(b.merged, true);
  assert.equal(b.item.id, a.item.id);
  assert.equal(d.items[list].length, 1);
  assert.equal(b.item.quantity, 3);
  assert.equal(b.item.estimated_total, S.listTotals(d, list).total);
  // a different unit is a different line
  S.addItem(d, nz, list, { name: 'Bananas', quantity: 6, unit: 'ea' }, LATER);
  assert.equal(d.items[list].length, 2);
  // once it is ticked, adding it again starts a new line
  S.checkItem(d, a.item.id, true, LATER);
  S.addItem(d, nz, list, { name: 'Bananas', quantity: 1 }, LATER);
  assert.equal(d.items[list].filter(i => i.name === 'Bananas').length, 3);
});

test('a family product remembers what the usual amount costs, so the next one is priced the same', () => {
  const d = fresh();
  const list = d.lists[0].id;
  const first = S.addItem(d, nz, list, { name: 'Oat milk', quantity: 2, unit: 'L', price: '1.50' }, NOW).item;
  assert.equal(first.estimated_total, 3);
  assert.equal(d.custom_products[0].price, 3);
  S.clearChecked(d, list);
  S.checkItem(d, first.id, true, NOW);
  S.clearChecked(d, list);
  const again = S.addItem(d, nz, list, { name: 'oat milk' }, LATER).item;
  assert.equal(again.quantity, 2);
  assert.equal(again.price, 1.5);
  assert.equal(again.estimated_total, 3);
  assert.equal(d.custom_products.length, 1);
});

test('amounts and prices are checked', () => {
  const d = fresh();
  const list = d.lists[0].id;
  assert.throws(() => S.addItem(d, nz, list, { name: '  ' }, NOW), (e: S.ShoppingError) => /what to buy/.test(e.message));
  assert.throws(() => S.addItem(d, nz, list, { name: 'Tin', price: 'lots' }, NOW), (e: S.ShoppingError) => /price/.test(e.message));
  assert.throws(() => S.addItem(d, nz, 'nope', { name: 'Tin' }, NOW), (e: S.ShoppingError) => e.code === 'not_found');
  const { item } = S.addItem(d, nz, list, { name: 'Tin', quantity: '1,5', price: '2,50' }, NOW);
  assert.equal(item.quantity, 1.5);
  assert.equal(item.price, 2.5);
  assert.equal(item.estimated_total, 3.75);
  // a bad amount falls back rather than breaking the list
  S.updateItem(d, nz, item.id, { quantity: '-3' }, NOW);
  assert.equal(item.quantity, 1.5);
  S.updateItem(d, nz, item.id, { price: '' }, NOW);
  assert.equal(item.price, null);
  assert.equal(item.estimated_total, null);
});

test('ticking, unticking, clearing and the total', () => {
  const d = fresh();
  const list = d.lists[0].id;
  const a = S.addItem(d, nz, list, { name: 'Milk - Whole', quantity: 2 }, NOW).item;       // 4.29 for 2 L
  const b = S.addItem(d, nz, list, { name: 'Tin of mystery', quantity: 1 }, NOW).item;     // no price
  const c = S.addItem(d, nz, list, { name: 'Bread', quantity: 1 }, NOW).item;
  let t = S.listTotals(d, list);
  assert.equal(t.count, 2);
  assert.equal(t.unpriced, 1);
  assert.equal(t.left, 3);
  assert.equal(t.total, Math.round((4.29 + c.estimated_total!) * 100) / 100);

  S.checkItem(d, a.id, true, LATER);
  assert.equal(a.checked_at, LATER);
  t = S.listTotals(d, list);
  assert.deepEqual([t.trolley, t.left], [1, 2]);
  S.checkItem(d, a.id, false, LATER);
  assert.equal(a.checked_at, null);

  assert.equal(S.checkAll(d, list, true, LATER), 3);
  assert.equal(S.checkAll(d, list, true, LATER), 0);
  S.checkItem(d, b.id, false, LATER);
  assert.equal(S.clearChecked(d, list), 2);
  assert.deepEqual(d.items[list].map(i => i.id), [b.id]);

  S.deleteItem(d, b.id);
  assert.equal(d.items[list].length, 0);
  assert.throws(() => S.deleteItem(d, b.id), (e: S.ShoppingError) => e.code === 'not_found');
});

test('search: exact, alias, part of a word, then a close spelling', () => {
  const d = fresh();
  assert.equal(S.searchProducts(d, nz, 'Milk - Whole')[0].id, 'prod_milk_whole');
  assert.equal(S.searchProducts(d, nz, 'blue top milk')[0].id, 'prod_milk_whole');
  assert.ok(S.searchProducts(d, nz, 'whol').some(p => p.id === 'prod_milk_whole'));
  assert.ok(S.searchProducts(d, nz, 'bananna').some(p => /banana/i.test(p.name)), 'a typo still finds bananas');
  assert.deepEqual(S.searchProducts(d, nz, ''), []);
  assert.deepEqual(S.searchProducts(d, nz, 'zzzzqx'), []);
  assert.ok(S.searchProducts(d, nz, 'milk', 3).length <= 3);
});

test('what the family buys most is offered first, and what is already on the list is not', () => {
  const d = fresh();
  const list = d.lists[0].id;
  const first = S.suggestions(d, nz, list, 5);
  assert.equal(first.length, 5);
  for (const name of ['Bread', 'Bread', 'Bread']) { const r = S.addItem(d, nz, list, { name, unit: 'loaf' }, NOW); S.checkItem(d, r.item.id, true, NOW); }
  S.addItem(d, nz, list, { name: 'Milk - Trim' }, NOW);
  const after = S.suggestions(d, nz, list, 5);
  assert.ok(!after.some(p => p.id === 'prod_milk_trim'), 'on the list already');
  assert.equal(after[0].name.toLowerCase().includes('bread') || after[0].id === S.exactProduct(d, nz, 'Bread')!.id, true, 'bread was bought three times');
});

test('the aisles come in shop order, and ticked things sit in the trolley', () => {
  const d = fresh();
  const list = d.lists[0].id;
  const veg = S.addItem(d, nz, list, { name: 'Bananas' }, NOW).item;
  S.addItem(d, nz, list, { name: 'Milk - Whole' }, NOW);
  S.addItem(d, nz, list, { name: 'Odd thing' }, NOW);
  let v = shoppingView(d, nz, list);
  assert.deepEqual(v.aisles.map(a => a.category.id), ['produce', 'dairy', 'other']);
  S.checkItem(d, veg.id, true, LATER);
  v = shoppingView(d, nz, list);
  assert.deepEqual(v.aisles.map(a => a.category.id), ['dairy', 'other']);
  assert.deepEqual(v.trolley.map(i => i.name), ['Bananas']);
});

test('amounts read naturally', () => {
  assert.equal(amountText({ quantity: 1, unit: 'ea' }), '');
  assert.equal(amountText({ quantity: 12, unit: 'ea' }), '12');
  assert.equal(amountText({ quantity: 2, unit: 'L' }), '2 L');
  assert.equal(amountText({ quantity: 1.5, unit: 'kg' }), '1.5 kg');
});

test('every region has a catalogue and its aisles, and an unknown region falls back to NZ', () => {
  assert.ok(S.REGIONS.length >= 9);
  for (const r of S.REGIONS) {
    const c = S.catalogFor(r);
    assert.ok(c.products.length > 50, r);
    const ids = new Set(c.categories.map(x => x.id));
    assert.ok(ids.has('other'), `${r} has an Other aisle`);
    for (const p of c.products) assert.ok(ids.has(p.category_id), `${r}: ${p.name} is in an aisle that exists`);
  }
  assert.equal(S.catalogFor('xx').region, 'NZ');
  assert.equal(S.catalogFor('gb').region, 'GB');
});

test('lists and items are saved, survive a restart, and a broken change leaves nothing behind', async () => {
  const db = await readyDb();
  const store = new ShoppingStore(db);
  await store.mutate(d => { S.ensureList(d, NOW); });
  const list = store.data.lists[0].id;
  await store.mutate(d => { S.addItem(d, nz, list, { name: 'Eggs' }, NOW); });
  const again = new ShoppingStore(db);
  await again.load();
  assert.equal(again.data.items[list].length, 1);
  const before = JSON.stringify(store.data);
  await assert.rejects(() => store.mutate(d => { S.addItem(d, nz, list, { name: 'Rice' }, NOW); S.addItem(d, nz, list, { name: '' }, NOW); }), /what to buy/);
  assert.equal(JSON.stringify(store.data), before);
});

test('the region is a setting that starts empty', async () => {
  const db = await readyDb();
  assert.equal((await loadSettings(db)).region, '');
  await setSetting(db, 'region', 'AU');
  assert.equal((await loadSettings(db)).region, 'AU');
  assert.equal(await getSetting(db, 'region'), 'AU');
});
