import { HA_CALENDARS_KEY, HA_EVENTS_KEY, parseCalendars, parseEventCache } from '../src/core/ha-calendar.ts';
import { setSeasonal } from '../src/core/chores-logic.ts';
// The app's real sync service talking to a fake Home Assistant that runs the integration's real sync code
// (tools/fake_ha_server.py). Skipped when Python, its websockets package or the integration folder is not there.
import { test, before, after, afterEach, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { existsSync } from 'node:fs';
import { readyDb, testPlatform } from './helpers.ts';
import { ChoresStore } from '../src/core/chores-store.ts';
import { CalendarStore } from '../src/core/calendar-store.ts';
import { FinanceStore } from '../src/core/finance-store.ts';
import { ShoppingStore } from '../src/core/shopping-store.ts';
import { RecipesStore } from '../src/core/recipes-store.ts';
import { PeopleRepo } from '../src/core/people.ts';
import { SyncService, type Address, type FirstSync, type SecretStore, HOUSEHOLD_KEY , LATITUDE_KEY } from '../src/core/sync-service.ts';
import { localDocs } from '../src/core/sync-local.ts';
import * as C from '../src/core/calendar-logic.ts';
import * as S from '../src/core/shopping-logic.ts';
import * as F from '../src/core/finance-logic.ts';
import * as R from '../src/core/recipes-logic.ts';
import { setIdGenerator } from '../src/core/chores-logic.ts';
import { PICTURES_KEY, parsePictures } from '../src/core/pictures.ts';
import { getSetting } from '../src/core/settings.ts';

const INTEGRATION = new URL('../../ksh-family-hub/custom_components/ksh_family_hub', import.meta.url).pathname;
const canRun = existsSync(`${INTEGRATION}/sync/core.py`) && spawnSync('python3', ['-c', 'import websockets']).status === 0;
const NOW = '2026-11-25T08:00:00.000Z';
const TOKEN = 'test-token';

let proc: ChildProcess | null = null;
let port = 0;
let control: WebSocket;
let ctlId = 0;
const waiting = new Map<number, (m: any) => void>();
const services: SyncService[] = [];
afterEach(() => { for (const s of services.splice(0)) s.pause(); });
beforeEach(async () => { if (canRun && control) await server('reset'); });

before(async () => {
  if (!canRun) return;
  proc = spawn('python3', ['tools/fake_ha_server.py', '--token', TOKEN, '--integration', INTEGRATION], { stdio: ['ignore', 'pipe', 'inherit'] });
  port = await new Promise<number>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('fake server did not start')), 8000);
    proc!.stdout!.on('data', (b: Buffer) => { const m = /PORT (\d+)/.exec(String(b)); if (m) { clearTimeout(t); resolve(+m[1]); } });
  });
  control = new WebSocket(`ws://127.0.0.1:${port}`);
  await new Promise<void>(resolve => {
    control.onmessage = ev => {
      const m = JSON.parse(String(ev.data));
      if (m.type === 'auth_required') control.send(JSON.stringify({ type: 'auth', access_token: TOKEN }));
      else if (m.type === 'auth_ok') resolve();
      else if (m.type === 'result') waiting.get(m.id)?.(m);
    };
  });
});
after(() => { try { control?.close(); } catch { /* closed */ } proc?.kill(); });

/** Change or read the fake server's data directly, the way a card in Home Assistant would. */
function server(op: string, extra: Record<string, unknown> = {}): Promise<any> {
  const id = ++ctlId;
  return new Promise((resolve, reject) => {
    waiting.set(id, m => (m.success ? resolve(m.result) : reject(new Error(m.error.message))));
    control.send(JSON.stringify({ id, type: 'test/command', op, ...extra }));
  });
}

async function phone(opts: { addresses?: Address[]; token?: string; first?: FirstSync; factory?: (url: string) => any } = {}) {
  let n = 0;
  setIdGenerator(() => `p${++n}`);
  const db = await readyDb();
  const stores = { chores: new ChoresStore(db), calendar: new CalendarStore(db), finance: new FinanceStore(db), shopping: new ShoppingStore(db), recipes: new RecipesStore(db) };
  await Promise.all(Object.values(stores).map(s => s.load()));
  const platform = testPlatform();
  const repo = new PeopleRepo(db, platform);
  await stores.shopping.mutate(d => { S.ensureList(d, NOW); });
  const secrets = new Map<string, string>();
  const store: SecretStore = { get: async k => secrets.get(k) ?? null, set: async (k, v) => { secrets.set(k, v); }, delete: async k => { secrets.delete(k); } };
  const applied: string[][] = [];
  const svc = new SyncService({ db, docs: localDocs(db, stores, () => NOW), secrets: store, socketFactory: opts.factory ?? (url => new WebSocket(url) as any), now: () => NOW, onApplied: d => applied.push(d) });
  services.push(svc);
  await svc.load();
  const addresses = opts.addresses ?? [{ name: 'Home', url: `http://127.0.0.1:${port}` }];
  await svc.enable(addresses, opts.token ?? TOKEN, opts.first ?? 'merge');
  return { db, stores, repo, svc, applied, platform };
}

const ev = (title: string, extra: Record<string, unknown> = {}) => ({ title, date: '2026-11-26', ...extra });
const titles = (events: any[]) => events.map(e => e.title).sort();

test('first sync: a fresh phone receives what Home Assistant has, and a second sync changes nothing', { skip: !canRun }, async () => {
  await server('add_event', { event: ev('Dentist') });
  await server('add_person', { ref: 'mia-ha', name: 'Mia', role: 'child' });
  await server('clear_events');
  const p = await phone();
  await p.svc.syncNow();
  assert.equal(p.svc.status.phase, 'idle', p.svc.status.message ?? '');
  assert.deepEqual(titles(p.stores.calendar.data.events), ['Dentist']);
  assert.deepEqual((await p.repo.list()).map(x => x.name), ['Mia']);
  assert.ok(p.applied.flat().includes('calendar'));
  assert.equal(await p.svc.hasLocalChanges(), false);
  await server('clear_events');
  await p.svc.syncNow();
  const after = await server('dump');
  assert.deepEqual(after.events, [], 'a second sync wrote nothing to Home Assistant');
  assert.equal(p.svc.status.phase, 'idle');
});

test('what is added on the phone reaches Home Assistant, and what is added there reaches the phone', { skip: !canRun }, async () => {
  const p = await phone({ first: 'ha' });
  await p.svc.syncNow();
  await p.stores.calendar.mutate(d => { C.addEvent(d, { title: 'Phone event', date: '2026-11-27' }); });
  assert.equal(await p.svc.hasLocalChanges(), true);
  await server('add_event', { event: ev('Home event') });
  await p.svc.syncNow();
  const dump = await server('dump');
  assert.ok(titles(dump.calendar.events).includes('Phone event'));
  assert.ok(titles(p.stores.calendar.data.events).includes('Home event'));
  assert.deepEqual(titles(p.stores.calendar.data.events), titles(dump.calendar.events));
  assert.equal(await p.svc.hasLocalChanges(), false);
});

test('edits to the same event on both sides: both are kept, and for the same field Home Assistant wins', { skip: !canRun }, async () => {
  await server('add_event', { event: ev('Swim', { location: '' , notes: '' }) });
  const p = await phone({ first: 'ha' });
  await p.svc.syncNow();
  const id = p.stores.calendar.data.events.find(e => e.title === 'Swim')!.id;
  await p.stores.calendar.mutate(d => { C.updateEvent(d, id, { title: 'Swim (phone)', notes: 'goggles' }); });
  await server('edit_event', { title: 'Swim', event: { title: 'Swim (home)', location: 'Pool' } });
  await p.svc.syncNow();
  const e = p.stores.calendar.data.events.find(x => x.id === id)!;
  assert.equal(e.title, 'Swim (home)');
  assert.equal(e.notes, 'goggles');
  assert.equal(e.location, 'Pool');
  const onServer = (await server('dump')).calendar.events.find((x: any) => x.id === id);
  assert.equal(onServer.notes, 'goggles');
  assert.equal(onServer.title, 'Swim (home)');
});

test('deleting: a delete on the phone removes it at home, and a delete at home removes it from the phone', { skip: !canRun }, async () => {
  await server('add_event', { event: ev('Gone from phone') });
  await server('add_event', { event: ev('Gone from home') });
  await server('add_event', { event: ev('Stays') });
  const p = await phone({ first: 'ha' });
  await p.svc.syncNow();
  await p.stores.calendar.mutate(d => { C.deleteEvent(d, d.events.find(e => e.title === 'Gone from phone')!.id); });
  await server('delete_event', { title: 'Gone from home' });
  await p.svc.syncNow();
  assert.deepEqual(titles(p.stores.calendar.data.events), ['Stays']);
  assert.deepEqual(titles((await server('dump')).calendar.events), ['Stays']);
});

test('shopping: lists and ticks sync, private lists stay private, and which list is open stays on the phone', { skip: !canRun }, async () => {
  await server('add_list', { ref: 'L-home', name: 'Weekly shop' });
  await server('add_list', { ref: 'L-secret', name: 'Birthday present', owner_id: 'someone' });
  await server('add_item', { ref: 'i1', list_id: 'L-home', name: 'Milk', category_id: 'dairy', quantity: 2, unit: 'L' });
  await server('add_item', { ref: 'i2', list_id: 'L-secret', name: 'Hidden', category_id: 'other' });
  const p = await phone();                                   // starts with the app's own empty "Shopping" list
  await p.svc.syncNow();
  assert.equal(p.svc.status.phase, 'idle', p.svc.status.message ?? '');
  const d = p.stores.shopping.data;
  assert.deepEqual(d.lists.map(l => l.name), ['Weekly shop'], "the empty starter list is not added on top of the family's lists; the private list never arrives");
  assert.equal(d.lists.filter(l => l.active).length, 1);
  assert.deepEqual(d.items['L-home'].map(i => [i.name, i.quantity, i.unit]), [['Milk', 2, 'L']]);
  // tick it on the phone, add another
  await p.stores.shopping.mutate(x => { S.checkItem(x, 'i1', true, NOW); S.addItem(x, S.catalogFor('NZ'), 'L-home', { name: 'Bananas' }, NOW); });
  await p.svc.syncNow();
  const dump = await server('dump');
  assert.equal(dump.shopping.items['L-home'].find((i: any) => i.id === 'i1').checked, true);
  assert.ok(dump.shopping.items['L-home'].some((i: any) => i.name === 'Bananas'));
  assert.ok(!('L-secret' in dump.shopping.items) && dump.shopping.lists.every((l: any) => l.id !== 'L-secret'), 'a private list is not offered to the phone');
  // the private list is still on the server, untouched
  await server('check_item', { ref: 'i1', checked: false });
  await p.svc.syncNow();
  assert.equal(p.stores.shopping.data.items['L-home'].find(i => i.id === 'i1')!.checked, false);
});

test('a phone with its own shopping list and Home Assistant with none: the list goes up', { skip: !canRun }, async () => {
  const p = await phone();
  await p.stores.shopping.mutate(d => { S.addItem(d, S.catalogFor('NZ'), d.lists[0].id, { name: 'Eggs' }, NOW); });
  await p.svc.syncNow();
  const dump = await server('dump');
  assert.equal(dump.shopping.lists.length, 1);
  assert.equal(dump.shopping.lists[0].name, 'Shopping');
  assert.deepEqual(Object.values<any>(dump.shopping.items)[0].map((i: any) => i.name), ['Eggs']);
});

test('pocket money paid on both sides is one payment', { skip: !canRun }, async () => {
  const p = await phone();
  const key = 'pocket:mia:2026-11-16';
  await p.stores.finance.mutate(d => { F.deposit(d, 'mia', 'bank', 800, 'Pocket money', NOW, 'system', 'pocket', key); });
  await server('deposit', { person: 'mia', account: 'bank', amount: 800, kind: 'pocket', key });
  await p.svc.syncNow();
  assert.equal(p.stores.finance.data.transactions.filter(t => t.key === key).length, 1);
  assert.equal((await server('dump')).finance.transactions.filter((t: any) => t.key === key).length, 1);
  assert.equal(F.balanceOf(p.stores.finance.data, 'mia').bank, 800);
});

test('people: what Home Assistant knows about a person that the phone does not use goes back unchanged', { skip: !canRun }, async () => {
  await server('add_person', { ref: 'alex-ha', name: 'Alex', role: 'adult', user_id: 'ha-user-1' });
  const p = await phone({ first: 'ha' });
  await p.svc.syncNow();
  const person = (await p.repo.list())[0];
  await p.repo.update(person.id, { name: 'Alex', emoji: '🦊' });
  await p.svc.syncNow();
  const onServer = (await server('dump')).people.people[0];
  assert.equal(onServer.emoji, '🦊');
  assert.equal(onServer.user_id, 'ha-user-1', 'the Home Assistant login link survived a round trip through the phone');
});

test('recipes and the meal plan sync', { skip: !canRun }, async () => {
  const p = await phone();
  let recipeId = '';
  await p.stores.recipes.mutate(d => { const r = R.addRecipe(d, { name: 'Pancakes', ingredients: [{ name: 'flour', amount: '1', unit: 'cup' }], servings: 4, tags: ['Quick'] }, NOW); recipeId = r.id; R.addPlanEntry(d, r.id, '2026-11-26', 'breakfast', 4); });
  await p.svc.syncNow();
  const dump = await server('dump');
  assert.equal(dump.recipes.recipes[0].name, 'Pancakes');
  assert.equal(dump.recipes.meal_plan[0].recipe_id, recipeId);
  await server('add_recipe', { recipe: { id: 'r-home', name: 'Toast', ingredients: [], instructions: ['Toast it'] } });
  await p.svc.syncNow();
  assert.deepEqual(p.stores.recipes.data.recipes.map(r => r.name).sort(), ['Pancakes', 'Toast']);
});

test('a wrong token is reported, and nothing is lost', { skip: !canRun }, async () => {
  const p = await phone({ token: 'wrong' });
  await p.stores.calendar.mutate(d => { C.addEvent(d, { title: 'Kept', date: '2026-11-26' }); });
  await p.svc.syncNow();
  assert.equal(p.svc.status.phase, 'error');
  assert.match(p.svc.status.message ?? '', /access token/);
  assert.deepEqual(titles(p.stores.calendar.data.events), ['Kept']);
});

test('the second address is used when the first cannot be reached, and the one that worked is tried first next time', { skip: !canRun }, async () => {
  const p = await phone({ addresses: [{ name: 'Home', url: 'http://127.0.0.1:9' }, { name: 'Nabu Casa', url: `http://127.0.0.1:${port}` }] });
  await p.svc.syncNow();
  assert.equal(p.svc.status.phase, 'idle', p.svc.status.message ?? '');
  assert.equal(p.svc.status.via, `http://127.0.0.1:${port}`);
  assert.equal(p.svc.config.lastGood, `http://127.0.0.1:${port}`);
});

test('nothing reachable: the phone says so and keeps working, and syncs when it is back', { skip: !canRun }, async () => {
  const p = await phone({ addresses: [{ name: 'Home', url: 'http://127.0.0.1:9' }] });
  await p.stores.calendar.mutate(d => { C.addEvent(d, { title: 'Made offline', date: '2026-11-26' }); });
  await p.svc.syncNow();
  assert.equal(p.svc.status.phase, 'offline');
  assert.match(p.svc.status.message ?? '', /kept on this phone/);
  assert.equal(await p.svc.hasLocalChanges(), true);
  await p.svc.updateAddresses([{ name: 'Home', url: `http://127.0.0.1:${port}` }]);
  await p.svc.syncNow();
  assert.equal(p.svc.status.phase, 'idle');
  assert.ok(titles((await server('dump')).calendar.events).includes('Made offline'));
});

test('if Home Assistant changes while the phone is merging, the phone looks again instead of overwriting', { skip: !canRun }, async () => {
  await server('add_event', { event: ev('Base') });
  let injected = false;
  const factory = (url: string) => {
    const ws = new WebSocket(url);
    const realSend = ws.send.bind(ws);
    ws.send = (data: any) => {
      const m = JSON.parse(String(data));
      if (m.type === 'ksh_sync/push' && m.doc === 'calendar' && !injected) {
        injected = true;
        server('add_event', { event: ev('Sneaked in') }).then(() => realSend(data));      // changed at home just before the push arrives
      } else realSend(data);
    };
    return ws as any;
  };
  const p = await phone({ first: 'ha', factory });
  await p.svc.syncNow();
  await p.stores.calendar.mutate(d => { C.addEvent(d, { title: 'Phone side', date: '2026-11-26' }); });
  await p.svc.syncNow();
  assert.ok(injected);
  const dump = await server('dump');
  assert.deepEqual(titles(dump.calendar.events), ['Base', 'Phone side', 'Sneaked in']);
  assert.deepEqual(titles(p.stores.calendar.data.events), ['Base', 'Phone side', 'Sneaked in']);
});

test('while connected, Home Assistant tells the phone when something changes', { skip: !canRun }, async () => {
  const p = await phone({ first: 'ha' });
  await p.svc.syncNow();
  let heard = 0;
  await p.svc.listen(() => { heard++; });
  await server('add_event', { event: ev('Live') });
  await new Promise(r => setTimeout(r, 300));
  assert.ok(heard >= 1);
  await p.svc.syncNow();
  assert.ok(titles(p.stores.calendar.data.events).includes('Live'));
});

test('switching sync off keeps the data; forgetting also drops the token and starts over next time', { skip: !canRun }, async () => {
  const p = await phone({ first: 'ha' });
  await server('add_event', { event: ev('Remembered') });
  await p.svc.syncNow();
  await p.svc.disable(false);
  assert.equal(p.svc.status.phase, 'off');
  assert.ok(titles(p.stores.calendar.data.events).includes('Remembered'));
  assert.equal(p.svc.hasToken, true);
  await p.svc.disable(true);
  assert.equal(p.svc.hasToken, false);
  assert.equal(p.svc.config.addresses.length, 0);
  assert.equal((await p.db.all('SELECT * FROM sync_base')).length, 0);
});

test('testing a connection reports what Home Assistant answered', { skip: !canRun }, async () => {
  const p = await phone();
  const ok = await p.svc.test([{ name: 'x', url: `http://127.0.0.1:${port}` }], TOKEN);
  assert.deepEqual(ok.docs, ['people', 'chores', 'calendar', 'finance', 'shopping', 'recipes']);
  await assert.rejects(() => p.svc.test([{ name: 'x', url: `http://127.0.0.1:${port}` }], 'nope'), /access token/);
  await assert.rejects(() => p.svc.test([{ name: 'x', url: 'http://127.0.0.1:9' }], TOKEN), /connect/i);
});

test('pictures: the one Home Assistant has for a linked person is looked up, and a picture of their own syncs back', { skip: !canRun }, async () => {
  await server('add_person', { ref: 'sam-ha', name: 'Sam', role: 'adult', user_id: 'login1' });
  await server('add_state', { entity_id: 'person.sam', attributes: { user_id: 'login1', entity_picture: '/api/image/serve/abc/512x512' } });
  const p = await phone();
  await p.svc.syncNow();
  assert.equal(p.svc.status.phase, 'idle', p.svc.status.message ?? '');
  assert.equal(await getSetting(p.db, HOUSEHOLD_KEY), 'The Test Family');
  const sam = (await p.repo.list()).find(x => x.name === 'Sam')!;
  assert.equal(sam.userId, 'login1');
  assert.deepEqual(parsePictures(await getSetting(p.db, PICTURES_KEY)), { login1: '/api/image/serve/abc/512x512' });
  await p.repo.update(sam.id, { photo: 'data:image/jpeg;base64,AAAA' });
  await p.svc.syncNow();
  const home = (await server('dump')).people.people.find((x: any) => x.id === sam.id);
  assert.equal(home.photo, 'data:image/jpeg;base64,AAAA');
  assert.equal(home.user_id, 'login1');
  await p.svc.disable(true);
  assert.deepEqual(parsePictures(await getSetting(p.db, PICTURES_KEY)), {});
  assert.equal(await getSetting(p.db, HOUSEHOLD_KEY), '');
});


test('home assistant calendars: picked ones are fetched and kept, seasons follow the latitude, and seasonal choices sync', { skip: !canRun }, async () => {
  await server('add_state', { entity_id: 'calendar.holidays', attributes: { friendly_name: 'Holidays' } });
  const p = await phone();
  await p.svc.syncNow();
  assert.equal(await getSetting(p.db, LATITUDE_KEY), '-36.8');
  assert.deepEqual(parseCalendars(await getSetting(p.db, HA_CALENDARS_KEY)), [{ entity: 'calendar.holidays', name: 'Holidays' }]);
  assert.deepEqual(parseEventCache(await getSetting(p.db, HA_EVENTS_KEY)).events, []);
  await p.stores.calendar.mutate(d => { d.settings.ha_calendars = ['calendar.holidays', 'calendar.gone']; });
  await p.stores.chores.mutate(d => { setSeasonal(d, '2026-12-01', { itemId: 'watering', how: 'skipped' }); });
  await p.svc.refreshCalendars();
  assert.equal(p.svc.status.phase, 'idle', p.svc.status.message ?? '');
  const kept = parseEventCache(await getSetting(p.db, HA_EVENTS_KEY));
  assert.deepEqual(kept.events.map(e => [e.title, e.name]), [['Public holiday', 'Holidays']]);
  assert.deepEqual((await server('dump')).chores.seasonal.handled.watering, { how: 'skipped', on: '2026-12-01' });
  await p.svc.disable(true);
  assert.deepEqual(parseEventCache(await getSetting(p.db, HA_EVENTS_KEY)).events, []);
});
