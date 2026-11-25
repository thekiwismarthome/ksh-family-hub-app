import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as F from '../src/core/finance-logic.ts';
import * as V from '../src/core/finance-view.ts';
import { setIdGenerator } from '../src/core/chores-logic.ts';
import type { Person } from '../src/core/people.ts';

const person = (id: string, role: Person['role']): Person => ({ id, name: id, preferredName: '', emoji: '🙂', color: '#fff', role, photo: null, hasPin: false, notify: null });
const mum = person('mum', 'adult'), mia = person('mia', 'child'), leo = person('leo', 'child'), gran = person('gran', 'guest');
const people = [mum, mia, leo, gran];

function fresh() {
  let n = 0; setIdGenerator(() => `id${++n}`);
  const d = F.emptyFinance();
  const T = (m: number) => `2026-11-25T08:0${m}:00Z`;
  F.deposit(d, 'mia', 'cash', 500, 'Birthday', T(1), 'mum');
  F.deposit(d, 'mia', 'bank', 2000, '', T(2), 'mum');
  F.deposit(d, 'leo', 'cash', 150, '', T(3), 'mum');
  F.spend(d, 'mia', { cash: 100, bank: 500 }, 'Book', T(4), 'mum');
  F.transfer(d, 'mia', 'bank', 'cash', 1000, T(5), 'mum');
  F.deposit(d, 'mum', 'cash', 999, 'Mum money', T(6), 'mum');
  return d;
}

test('who sees whose money', () => {
  const d = fresh();
  assert.deepEqual(V.accountRows(d, people, mum).map(r => r.person.id), ['mum', 'mia', 'leo'], 'an adult sees every child, and anyone with money (in the order of the people list)');
  assert.deepEqual(V.accountRows(d, people, mia).map(r => r.person.id), ['mia']);
  assert.deepEqual(V.accountRows(d, people, gran), []);
  assert.deepEqual(V.accountRows(d, people, null), []);
  const row = V.accountRows(d, people, mia)[0];
  assert.deepEqual([row.cash, row.bank], [500 - 100 + 1000, 2000 - 500 - 1000]);
  // a child with no money yet still has accounts
  const empty = V.accountRows(F.emptyFinance(), people, mum);
  assert.deepEqual(empty.map(r => [r.person.id, r.cash, r.bank]), [['mia', 0, 0], ['leo', 0, 0]]);
});

test('the history shows one line for a purchase paid from both accounts and one for a transfer', () => {
  const d = fresh();
  const h = V.history(d, mum);
  assert.deepEqual(h.map(e => e.note), ['Mum money', 'Bank to Cash', 'Book', 'Money in', 'Money in', 'Birthday']);
  const book = h.find(e => e.note === 'Book')!;
  assert.equal(book.amount, -600);
  assert.equal(book.accounts, 'Bank + Cash');
  assert.equal(book.ids.length, 2);
  const move = h.find(e => e.kind === 'transfer')!;
  assert.equal(move.amount, 0);
  assert.equal(move.accounts, 'Bank → Cash');
  // a child only sees their own
  assert.ok(V.history(d, mia).every(e => e.person_id === 'mia'));
  assert.deepEqual(V.history(d, gran), []);
  assert.equal(V.history(d, mum, 2).length, 2);
});

test('a cancelled purchase is marked and the balance goes back', () => {
  const d = fresh();
  const book = V.history(d, mum).find(e => e.note === 'Book')!;
  F.voidTransaction(d, book.ids[0]);
  assert.equal(V.history(d, mum).find(e => e.note === 'Book')!.void, true);
  const row = V.accountRows(d, people, mum).find(r => r.person.id === 'mia')!;
  assert.deepEqual([row.cash, row.bank], [500 + 1000, 2000 - 1000]);
});
