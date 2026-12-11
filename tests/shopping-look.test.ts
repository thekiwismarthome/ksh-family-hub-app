import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../src/core/shopping-logic.ts';
import { DEFAULT_PREFS, parsePrefs, pictureFor, price, recentProducts, sections, tileColumns } from '../src/core/shopping-look.ts';
import { aisleFor, cleanBarcode, fromOpenFoodFacts, lookUpBarcode, matchByName } from '../src/core/barcode.ts';
import { setIdGenerator } from '../src/core/chores-logic.ts';
import { shoppingFromSync, shoppingToSync } from '../src/core/sync-local.ts';

const NOW = '2026-12-11T08:00:00.000Z';
const nz = S.catalogFor('NZ');
let n = 0;
const fresh = () => { setIdGenerator(() => `id${++n}`); const d = S.emptyShopping(); S.ensureList(d, NOW); return d; };

test('what the phone likes to see is remembered, and nonsense falls back to the hub defaults', () => {
  assert.deepEqual(parsePrefs(null), DEFAULT_PREFS);
  assert.deepEqual(parsePrefs('not json'), DEFAULT_PREFS);
  assert.deepEqual(parsePrefs('{"view":"tile","sort":"alphabetical","showPrice":false,"columns":4}'),
    { ...DEFAULT_PREFS, view: 'tile', sort: 'alphabetical', showPrice: false, columns: 4 });
  assert.equal(parsePrefs('{"columns":40}').columns, 'auto');
});

test('three tiles across on a phone, more on a tablet, or what was chosen', () => {
  assert.equal(tileColumns(380, 'auto'), 3);
  assert.equal(tileColumns(900, 'auto'), 7);
  assert.equal(tileColumns(2000, 'auto'), 8);
  assert.equal(tileColumns(380, 5), 5);
});

test('the list view keeps ticked items in their aisle, tiles leave them out', () => {
  const d = fresh();
  const id = d.lists[0].id;
  const milk = S.addItem(d, nz, id, { name: 'Milk' }, NOW).item;
  S.addItem(d, nz, id, { name: 'Bananas' }, NOW);
  S.addItem(d, nz, id, { name: 'Butter' }, NOW);
  S.checkItem(d, milk.id, true, NOW);
  const list = sections(d, nz, id, 'list', 'category', true);
  const dairy = list.find(s => s.id === milk.category_id)!;
  assert.equal(dairy.items.at(-1)!.id, milk.id, 'ticked goes last in its aisle');
  assert.equal(list.flatMap(s => s.items).length, 3);
  assert.equal(sections(d, nz, id, 'tile', 'category', true).flatMap(s => s.items).length, 2);
  const az = sections(d, nz, id, 'list', 'alphabetical', true);
  assert.equal(az.length, 1);
  assert.equal(az[0].name, null);
  assert.deepEqual(az[0].items.map(i => i.checked), [false, false, true]);
});

test('recently used offers what was ticked off, never what is still waiting', () => {
  const d = fresh();
  const id = d.lists[0].id;
  const milk = S.addItem(d, nz, id, { name: 'Milk' }, NOW).item;
  const recent = () => recentProducts(d, nz, id, 8);
  assert.equal(recent().some(p => p.id === milk.product_id), false);
  S.checkItem(d, milk.id, true, NOW);
  assert.equal(recent()[0].id, milk.product_id);
  assert.equal(recent().length, 8);
});

test('a picture is the photo, else the drawn icon, else an emoji', () => {
  assert.deepEqual(pictureFor('Milk', 'dairy', 'https://x/y.jpg'), { kind: 'photo', uri: 'https://x/y.jpg' });
  assert.equal(pictureFor('Milk - Whole', 'dairy').kind, 'icon');
  assert.deepEqual(pictureFor('Zzz', 'frozen'), { kind: 'emoji', text: '🧊' });
});

test('prices read the way the hub writes them', () => {
  assert.equal(price(3.5, 'NZD'), '$3.50');
  assert.equal(price(2, 'GBP'), '£2.00');
});

test('only shop barcodes are accepted', () => {
  assert.equal(cleanBarcode('9400547002634'), '9400547002634');
  assert.equal(cleanBarcode('https://example.com'), null);
  assert.equal(cleanBarcode('12'), null);
});

test('Open Food Facts answers become something to add', () => {
  assert.equal(aisleFor(['en:dairies', 'en:milks']), 'dairy');
  assert.equal(aisleFor([]), 'pantry');
  const got = fromOpenFoodFacts({ status: 1, product: { product_name: ' Trim Milk ', categories_tags: ['en:milks'], image_front_url: 'https://img/x.jpg' } });
  assert.deepEqual(got, { name: 'Trim Milk', category_id: 'dairy', unit: 'ea', price: null, image_url: 'https://img/x.jpg', product_id: null });
  assert.equal(fromOpenFoodFacts({ status: 0 }), null);
  assert.equal(fromOpenFoodFacts(null), null);
  assert.ok(matchByName(fresh(), nz, 'Bananas'));
});

test('a barcode is looked up on the phone, then Home Assistant, then online', async () => {
  const d = fresh();
  const asked: string[] = [];
  const none = { ha: async (t: string) => { asked.push(t); return null; }, off: async () => { asked.push('off'); return { status: 1, product: { product_name: 'Beans' } }; } };
  const online = await lookUpBarcode(d, '123456789', none);
  assert.equal(online.found, 'online');
  assert.deepEqual(asked, ['ksh_shopping/products/search_by_barcode', 'ksh_shopping/openfoodfacts/fetch', 'off']);
  const ha = await lookUpBarcode(d, '123456789', { ha: async () => ({ product: { name: 'Our beans', category_id: 'pantry', price: 2 } }), off: async () => null });
  assert.equal(ha.found, 'known');
  d.barcodes = { '123456789': { name: 'Saved beans', category_id: 'pantry', unit: 'can', price: 1.5, image_url: null, product_id: null } };
  const mine = await lookUpBarcode(d, '123456789', none);
  assert.equal(mine.found === 'known' && mine.item.name, 'Saved beans');
  assert.equal((await lookUpBarcode(fresh(), '999999999', { ha: async () => null, off: async () => null })).found, 'nothing');
});

test('a photo and barcode travel with the item, and the scanned barcodes stay on the phone through a sync', () => {
  const d = fresh();
  const id = d.lists[0].id;
  const { item } = S.addItem(d, nz, id, { name: 'Beans', imageUrl: 'https://img/b.jpg', barcode: '123456789' }, NOW);
  assert.equal(item.image_url, 'https://img/b.jpg');
  assert.equal(item.barcode, '123456789');
  d.barcodes = { '123456789': { name: 'Beans', category_id: 'pantry', unit: 'ea', price: null, image_url: null, product_id: null } };
  shoppingFromSync(d, shoppingToSync(d));
  assert.equal(d.barcodes['123456789'].name, 'Beans');
  assert.equal(d.items[id][0].barcode, '123456789');
});
