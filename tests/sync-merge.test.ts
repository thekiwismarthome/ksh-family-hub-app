import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canonical, mergeDoc, mergeRecord, same, sameDoc, type Json } from '../src/core/sync-merge.ts';
import { SCHEMAS } from '../src/core/sync-schema.ts';

const cal = SCHEMAS.calendar;
const ev = (id: string, title: string, extra: Record<string, Json> = {}) => ({ id, title, date: '2026-11-26', notes: '', ...extra });
const doc = (events: Json[], settings: Json = { show_chores: true }, reminded: Json = {}) => ({ events, settings, reminded });
const titles = (d: any) => d.events.map((e: any) => e.title);

test('values are compared by content, not by the order keys were written in', () => {
  assert.equal(canonical({ b: 1, a: [1, { d: 2, c: 3 }] }), canonical({ a: [1, { c: 3, d: 2 }], b: 1 }));
  assert.ok(same({ a: 1 }, { a: 1 }));
  assert.ok(!same({ a: 1 }, { a: 2 }));
  assert.ok(!same([1, 2], [2, 1]));
  assert.ok(same(undefined, undefined));
  assert.ok(!same(undefined, null));
});

test('when only one side changed, that change is kept', () => {
  const base = doc([ev('1', 'Dentist'), ev('2', 'Swim')]);
  const local = doc([ev('1', 'Dentist'), ev('2', 'Swim'), ev('3', 'Added on phone')]);
  assert.deepEqual(titles(mergeDoc(cal, base, local, base)), ['Dentist', 'Swim', 'Added on phone']);
  const remote = doc([ev('1', 'Dentist (moved)'), ev('2', 'Swim')]);
  assert.deepEqual(titles(mergeDoc(cal, base, base, remote)), ['Dentist (moved)', 'Swim']);
  // nothing changed anywhere
  assert.deepEqual(mergeDoc(cal, base, base, base), base);
});

test('unchanged phone: the result is exactly Home Assistant (so nothing needs sending)', () => {
  const base = doc([ev('1', 'A'), ev('2', 'B')]);
  const remote = doc([ev('2', 'B'), ev('9', 'New'), ev('1', 'A!')]);
  assert.ok(same(mergeDoc(cal, base, base, remote), remote));
});

test('changes on both sides to different things are both kept', () => {
  const base = doc([ev('1', 'Dentist'), ev('2', 'Swim')]);
  const local = doc([ev('1', 'Dentist'), ev('2', 'Swim club'), ev('3', 'Phone event')]);
  const remote = doc([ev('1', 'Dentist at 3'), ev('2', 'Swim'), ev('4', 'Home event')]);
  const m: any = mergeDoc(cal, base, local, remote);
  assert.deepEqual(titles(m), ['Dentist at 3', 'Swim club', 'Home event', 'Phone event']);
});

test('on the same record, different fields are both kept; the same field goes to Home Assistant', () => {
  const base = doc([ev('1', 'Dentist', { notes: '', location: '' })]);
  const local = doc([ev('1', 'Dentist (phone)', { notes: 'bring card', location: '' })]);
  const remote = doc([ev('1', 'Dentist (home)', { notes: '', location: '12 High St' })]);
  const e = (mergeDoc(cal, base, local, remote) as any).events[0];
  assert.equal(e.title, 'Dentist (home)', 'both changed the title: Home Assistant wins');
  assert.equal(e.notes, 'bring card', 'only the phone changed the notes');
  assert.equal(e.location, '12 High St', 'only Home Assistant changed the location');
});

test('deleting: a delete on one side stands, unless the other side changed that record, then Home Assistant wins', () => {
  const base = doc([ev('1', 'A'), ev('2', 'B'), ev('3', 'C')]);
  // phone deleted A; Home Assistant left it alone
  assert.deepEqual(titles(mergeDoc(cal, base, doc([ev('2', 'B'), ev('3', 'C')]), base)), ['B', 'C']);
  // Home Assistant deleted B; the phone left it alone
  assert.deepEqual(titles(mergeDoc(cal, base, base, doc([ev('1', 'A'), ev('3', 'C')]))), ['A', 'C']);
  // the phone deleted C but Home Assistant changed it: it stays, as Home Assistant has it
  assert.deepEqual(titles(mergeDoc(cal, base, doc([ev('1', 'A'), ev('2', 'B')]), doc([ev('1', 'A'), ev('2', 'B'), ev('3', 'C!')]))), ['A', 'B', 'C!']);
  // Home Assistant deleted A but the phone changed it: gone
  assert.deepEqual(titles(mergeDoc(cal, base, doc([ev('1', 'A!'), ev('2', 'B'), ev('3', 'C')]), doc([ev('2', 'B'), ev('3', 'C')]))), ['B', 'C']);
  // both deleted the same one
  assert.deepEqual(titles(mergeDoc(cal, base, doc([ev('2', 'B'), ev('3', 'C')]), doc([ev('2', 'B'), ev('3', 'C')]))), ['B', 'C']);
});

test('the same record added on both sides (no common base) is merged, not doubled', () => {
  const m: any = mergeDoc(cal, null, doc([ev('1', 'Dentist', { notes: 'phone' }), ev('2', 'Only phone')]), doc([ev('1', 'Dentist', { notes: 'home' }), ev('3', 'Only home')]));
  assert.deepEqual(titles(m), ['Dentist', 'Only home', 'Only phone']);
  assert.equal(m.events[0].notes, 'home');
});

test('settings are merged setting by setting', () => {
  const base = doc([], { show_chores: true, ha_calendars: [] });
  const local = doc([], { show_chores: false, ha_calendars: [] });
  const remote = doc([], { show_chores: true, ha_calendars: ['calendar.family'] });
  assert.deepEqual((mergeDoc(cal, base, local, remote) as any).settings, { show_chores: false, ha_calendars: ['calendar.family'] });
});

test('lists inside lists (shopping items by list) merge record by record', () => {
  const sh = SCHEMAS.shopping;
  const item = (id: string, name: string, checked = false) => ({ id, name, checked });
  const base = { lists: [{ id: 'L1', name: 'Shop' }], items: { L1: [item('a', 'Milk'), item('b', 'Bread')] } };
  const local = { lists: [{ id: 'L1', name: 'Shop' }], items: { L1: [item('a', 'Milk', true), item('b', 'Bread'), item('c', 'Eggs')] } };
  const remote = { lists: [{ id: 'L1', name: 'Shop' }, { id: 'L2', name: 'Hardware' }], items: { L1: [item('a', 'Milk'), item('b', 'Bread', true)], L2: [item('z', 'Nails')] } };
  const m: any = mergeDoc(sh, base, local, remote);
  assert.deepEqual(m.lists.map((l: any) => l.id), ['L1', 'L2']);
  assert.deepEqual(m.items.L1, [item('a', 'Milk', true), item('b', 'Bread', true), item('c', 'Eggs')]);
  assert.deepEqual(m.items.L2, [item('z', 'Nails')]);
  // a list deleted on the phone and untouched at home goes
  const gone = mergeDoc(sh, base, { lists: [], items: {} }, base) as any;
  assert.deepEqual(gone, { lists: [], items: {} });
});

test('pocket money paid on both sides is one payment, because the payment has a key', () => {
  const fin = SCHEMAS.finance;
  const tx = (id: string, key: string | null, amount: number) => ({ id, key, amount, void: false });
  const base = { transactions: [tx('t1', null, 500)] };
  const local = { transactions: [tx('t1', null, 500), tx('phone-id', 'pocket:mia:2026-11-16', 800)] };
  const remote = { transactions: [tx('t1', null, 500), tx('home-id', 'pocket:mia:2026-11-16', 800)] };
  const m: any = mergeDoc(fin, base, local, remote);
  assert.equal(m.transactions.length, 2);
  assert.equal(m.transactions[1].id, 'home-id', "Home Assistant's copy is kept");
  // a cancelled entry on one side is kept
  const voided = mergeDoc(fin, base, { transactions: [{ ...tx('t1', null, 500), void: true }] }, base) as any;
  assert.equal(voided.transactions[0].void, true);
});

test('a point awarded on both sides is one point (the ledger is matched by its key)', () => {
  const ch = SCHEMAS.chores;
  const e = (id: string, key: string, points: number) => ({ id, key, points });
  const base = { ledger: [e('1', 'k1', 2)] };
  const m: any = mergeDoc(ch, base, { ledger: [e('1', 'k1', 2), e('p', 'k2', 3)] }, { ledger: [e('1', 'k1', 2), e('h', 'k2', 3)] });
  assert.deepEqual(m.ledger.map((x: any) => x.key), ['k1', 'k2']);
});

test('maps of records: one chore done on the phone, another approved at home', () => {
  const ch = SCHEMAS.chores;
  const base = { instances: { 'a:2026-11-25': { status: 'open', points: 0 }, 'b:2026-11-25': { status: 'done', points: 0 } } };
  const local = { instances: { 'a:2026-11-25': { status: 'done', points: 0, done_by: 'mia' }, 'b:2026-11-25': { status: 'done', points: 0 } } };
  const remote = { instances: { 'a:2026-11-25': { status: 'open', points: 0 }, 'b:2026-11-25': { status: 'approved', points: 2 } } };
  const m: any = mergeDoc(ch, base, local, remote);
  assert.equal(m.instances['a:2026-11-25'].status, 'done');
  assert.equal(m.instances['a:2026-11-25'].done_by, 'mia');
  assert.equal(m.instances['b:2026-11-25'].status, 'approved');
  // old entries pruned on the phone are removed at home too
  const pruned = mergeDoc(ch, base, { instances: {} }, base) as any;
  assert.deepEqual(pruned.instances, {});
});

test('merging is repeatable: merging the result again with itself changes nothing', () => {
  const base = doc([ev('1', 'A'), ev('2', 'B')]);
  const local = doc([ev('1', 'A!'), ev('3', 'C')]);
  const remote = doc([ev('2', 'B!'), ev('4', 'D')]);
  const once = mergeDoc(cal, base, local, remote);
  assert.ok(same(mergeDoc(cal, once, once, once), once));
  // and after the result is sent to Home Assistant and kept as the new base, the phone has nothing more to say
  assert.ok(same(mergeDoc(cal, once, once, once), once));
});

test('the inputs are never changed', () => {
  const base = doc([ev('1', 'A')]), local = doc([ev('1', 'B'), ev('2', 'C')]), remote = doc([ev('1', 'D')]);
  const before = JSON.stringify([base, local, remote]);
  const m: any = mergeDoc(cal, base, local, remote);
  m.events[0].title = 'changed after';
  assert.equal(JSON.stringify([base, local, remote]), before);
});

test('mergeRecord on plain values and missing records', () => {
  assert.equal(mergeRecord(1, 1, 2), 2);
  assert.equal(mergeRecord(1, 3, 1), 3);
  assert.equal(mergeRecord(1, 3, 2), 2, 'both changed: Home Assistant');
  assert.equal(mergeRecord(undefined, 5, undefined), 5);
  assert.equal(mergeRecord(5, undefined, 5), undefined);
  assert.equal(mergeRecord(5, undefined, 6), 6);
  assert.equal(mergeRecord(5, 6, undefined), undefined);
  assert.deepEqual(mergeRecord({ a: 1 }, { a: 2 }, { b: 3 }), { b: 3 }, 'Home Assistant removed a field the phone changed: it is gone');
  assert.deepEqual(mergeRecord({ a: 1 }, { a: 1, c: 4 }, { a: 1, b: 3 }), { a: 1, b: 3, c: 4 });
});

test('a list in a different order is the same list, and Home Assistant\'s order is kept', () => {
  const base = doc([ev('1', 'A'), ev('2', 'B')]);
  const reordered = doc([ev('2', 'B'), ev('1', 'A')]);
  assert.ok(sameDoc(cal, base, reordered));
  assert.ok(!sameDoc(cal, base, doc([ev('2', 'B'), ev('1', 'A!')])));
  assert.deepEqual(titles(mergeDoc(cal, base, reordered, base)), ['A', 'B']);
  assert.deepEqual(titles(mergeDoc(cal, base, base, reordered)), ['B', 'A']);
  assert.ok(!sameDoc(cal, base, doc([ev('1', 'A')])), 'a missing record is a difference');
});
