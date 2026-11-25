import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readyDb } from './helpers.ts';
import { ChoresStore } from '../src/core/chores-store.ts';
import * as L from '../src/core/chores-logic.ts';
import { canSwitchTo, startingPerson } from '../src/core/actor.ts';
import type { Person } from '../src/core/people.ts';

const person = (over: Partial<Person>): Person => ({ id: 'x', name: 'X', preferredName: '', emoji: '🙂', color: '#fff', role: 'child', photo: null, hasPin: false, notify: null, ...over });

test('chores are saved, survive a restart, and a broken rule changes nothing', async () => {
  const db = await readyDb();
  const store = new ChoresStore(db);
  await store.mutate(d => { d.chores.push(L.cleanChore({ name: 'Make bed', points: 2, assignees: ['kid'] }, '2026-11-02')); });
  const id = store.data.chores[0].id;
  const kid = { id: 'kid', role: 'child' };
  await store.mutate(d => L.complete(d, id, '2026-11-25', kid, '2026-11-25T08:00:00Z'));
  assert.equal(store.data.instances[`${id}:2026-11-25`].status, 'done');

  // a second store on the same database sees it (this is what a restart is)
  const again = new ChoresStore(db);
  await again.load();
  assert.equal(again.data.instances[`${id}:2026-11-25`].status, 'done');

  // a rule broken part way leaves the saved and the in-memory document untouched
  const before = JSON.stringify(store.data);
  await assert.rejects(() => store.mutate(d => { d.gens['junk'] = 1; L.complete(d, id, '2026-11-25', kid, '2026-11-25T09:00:00Z'); }), (e: L.ChoreError) => e.code === 'conflict');
  assert.equal(JSON.stringify(store.data), before);
  const third = new ChoresStore(db);
  await third.load();
  assert.equal(JSON.stringify(third.data), before);
});

test('changes run one after another, and listeners hear about each', async () => {
  const store = new ChoresStore(await readyDb());
  let heard = 0;
  const off = store.subscribe(() => { heard++; });
  await Promise.all(Array.from({ length: 20 }, (_, i) => store.mutate(d => { d.ledger.push({ id: String(i), key: `k${i}`, person_id: 'p', points: 1, reason: '', at: '', kind: 'adjust' }); })));
  assert.equal(store.data.ledger.length, 20);
  assert.deepEqual(store.data.ledger.map(e => e.key), Array.from({ length: 20 }, (_, i) => `k${i}`));
  assert.equal(heard, 20);
  off();
  await store.mutate(() => 1);
  assert.equal(heard, 20);
});

test('every change publishes a new object, so screens that compare by identity redraw', async () => {
  const store = new ChoresStore(await readyDb());
  const a = store.data;
  await store.mutate(d => { d.celebrations['x'] = 'tape'; });
  const b = store.data;
  assert.notEqual(a, b);
  assert.notEqual(a.celebrations, b.celebrations);
  assert.equal(a.celebrations['x'], undefined);          // the old copy is not touched
  assert.equal(b.celebrations['x'], 'tape');
  await assert.rejects(() => store.mutate(() => { throw new Error('no'); }));
  assert.equal(store.data, b);                           // a failed change publishes nothing
});

test('a failure does not block the changes queued after it', async () => {
  const store = new ChoresStore(await readyDb());
  const bad = store.mutate(() => { throw new Error('boom'); });
  const good = store.mutate(d => { d.celebrations['a'] = 'tape'; });
  await assert.rejects(() => bad);
  await good;
  assert.equal(store.data.celebrations['a'], 'tape');
});

test('who can become whom on a shared phone', () => {
  const adult = person({ id: 'a', role: 'adult' });
  const adult2 = person({ id: 'a2', role: 'adult' });
  const lockedAdult = person({ id: 'a3', role: 'adult', hasPin: true });
  const kid = person({ id: 'k' });
  const kidPin = person({ id: 'k2', hasPin: true });
  assert.deepEqual(canSwitchTo(adult, adult2), { ok: true, needsPin: false });
  assert.deepEqual(canSwitchTo(kid, lockedAdult), { ok: true, needsPin: true });
  assert.equal(canSwitchTo(kid, adult2).ok, false);          // a child cannot become an adult who has no PIN
  assert.deepEqual(canSwitchTo(adult, kidPin), { ok: true, needsPin: true });
  assert.deepEqual(canSwitchTo(adult, kid), { ok: true, needsPin: false });
  assert.deepEqual(canSwitchTo(null, adult), { ok: true, needsPin: false });
  assert.deepEqual(canSwitchTo(kidPin, kidPin), { ok: true, needsPin: false });
});

test('the app starts as the person used last, else the first adult', () => {
  const kid = person({ id: 'k' }), adult = person({ id: 'a', role: 'adult' });
  assert.equal(startingPerson([kid, adult], 'k')?.id, 'k');
  assert.equal(startingPerson([kid, adult], 'gone')?.id, 'a');
  assert.equal(startingPerson([kid], null)?.id, 'k');
  assert.equal(startingPerson([], null), null);
});

test('reminders only fire once, in their window, and not when done', () => {
  const d = L.emptyData();
  d.chores.push(L.cleanChore({ name: 'Feed pets', points: 1, due_time: '17:30', remind: true }, '2026-11-02'));
  const at = (h: number, m: number) => new Date(2026, 10, 25, h, m);
  assert.equal(L.dueReminders(d, at(17, 29)).length, 0);
  assert.equal(L.dueReminders(d, at(17, 35)).length, 1);
  assert.equal(L.dueReminders(d, at(17, 50)).length, 0);       // the window has passed
  L.markReminded(d, d.chores[0], '2026-11-25');
  assert.equal(L.dueReminders(d, at(17, 35)).length, 0);       // already reminded
  const e = L.emptyData();
  e.chores.push(L.cleanChore({ name: 'Feed pets', points: 1, due_time: '17:30', remind: true }, '2026-11-02'));
  L.complete(e, e.chores[0].id, '2026-11-25', { id: 'a', role: 'adult' }, 'now');
  assert.equal(L.dueReminders(e, at(17, 35)).length, 0);       // done: nothing to remind
});
