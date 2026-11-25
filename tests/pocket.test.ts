import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readyDb } from './helpers.ts';
import { ChoresStore } from '../src/core/chores-store.ts';
import { FinanceStore } from '../src/core/finance-store.ts';
import { settlePocketMoney } from '../src/core/pocket-settle.ts';
import * as L from '../src/core/chores-logic.ts';
import * as F from '../src/core/finance-logic.ts';

/** A moment at local noon, so the family's day is the same wherever the tests run. */
const noon = (y: number, m: number, d: number) => new Date(y, m - 1, d, 12, 0).toISOString();

async function setup() {
  const db = await readyDb();
  const chores = new ChoresStore(db);
  const finance = new FinanceStore(db);
  await chores.mutate(d => {
    d.pocket.mia = { enabled: true, period: 'week', points: 10, amount: 800, account: 'bank', since: '2026-11-02', settled: null };
    const earn = (day: [number, number, number], points: number) => d.ledger.push({ id: `l${d.ledger.length}`, key: `k${d.ledger.length}`, person_id: 'mia', points, reason: 'chore', at: noon(...day), kind: 'chore' });
    earn([2026, 11, 3], 6); earn([2026, 11, 5], 4);      // week of 2 Nov: 10 points, enough
    earn([2026, 11, 10], 5);                              // week of 9 Nov: 5 points, not enough
    earn([2026, 11, 17], 12);                             // week of 16 Nov: 12 points, enough
    earn([2026, 11, 24], 30);                             // the current week is not finished
  });
  await finance.load();
  return { chores, finance };
}

test('finished weeks that earned enough are paid into the account, once', async () => {
  const { chores, finance } = await setup();
  const paid = await settlePocketMoney(chores, finance, '2026-11-25', '2026-11-25T08:00:00Z');
  assert.equal(paid, 2);
  assert.deepEqual(F.balanceOf(finance.data, 'mia'), { cash: 0, bank: 1600 });
  assert.deepEqual(finance.data.transactions.map(t => [t.kind, t.note, t.key]), [
    ['pocket', 'Pocket money (02 Nov – 08 Nov)', 'pocket:mia:2026-11-02'],
    ['pocket', 'Pocket money (16 Nov – 22 Nov)', 'pocket:mia:2026-11-16'],
  ]);
  assert.equal(chores.data.pocket.mia.settled, '2026-11-23');
  assert.deepEqual(chores.data.pocket_history.map(h => [h.start, h.paid]), [['2026-11-02', true], ['2026-11-09', false], ['2026-11-16', true]]);

  // asking again changes nothing
  assert.equal(await settlePocketMoney(chores, finance, '2026-11-25', '2026-11-25T09:00:00Z'), 0);
  assert.equal(finance.data.transactions.length, 2);
  assert.equal(chores.data.pocket_history.length, 3);

  // the week that was not finished is paid when it is
  assert.equal(await settlePocketMoney(chores, finance, '2026-11-30', '2026-11-30T08:00:00Z'), 1);
  assert.equal(F.balanceOf(finance.data, 'mia').bank, 2400);
});

test('if the phone stopped between paying and marking the week settled, nothing is paid twice', async () => {
  const { chores, finance } = await setup();
  // the first payment reached the money records, but the week was never marked settled
  await finance.mutate(d => { F.deposit(d, 'mia', 'bank', 800, 'Pocket money', '2026-11-25T07:00:00Z', 'system', 'pocket', 'pocket:mia:2026-11-02'); });
  assert.equal(await settlePocketMoney(chores, finance, '2026-11-25', '2026-11-25T08:00:00Z'), 1);
  assert.equal(F.balanceOf(finance.data, 'mia').bank, 1600);
  assert.equal(chores.data.pocket.mia.settled, '2026-11-23');
});

test('pocket money that is switched off, or has no amount, pays nothing but still moves on', async () => {
  const { chores, finance } = await setup();
  await chores.mutate(d => { d.pocket.mia.amount = 0; });
  assert.equal(await settlePocketMoney(chores, finance, '2026-11-25', '2026-11-25T08:00:00Z'), 0);
  assert.equal(finance.data.transactions.length, 0);
  assert.equal(chores.data.pocket.mia.settled, '2026-11-23');

  const second = await setup();
  await second.chores.mutate(d => { d.pocket.mia.enabled = false; });
  assert.equal(await settlePocketMoney(second.chores, second.finance, '2026-11-25', '2026-11-25T08:00:00Z'), 0);
  assert.equal(second.chores.data.pocket.mia.settled, null);
});

test('money shows in the chosen currency, and falls back to a dollar sign', async () => {
  const { money, setMoneyCurrency } = await import('../src/core/money.ts');
  setMoneyCurrency('');
  assert.equal(money(450), '$4.50');
  setMoneyCurrency('EUR');
  assert.match(money(450), /4[.,]50/);
  assert.match(money(450), /€/);
  setMoneyCurrency('ZZZZ');
  assert.equal(money(1234), '$12.34');
  setMoneyCurrency('');
});

test('finance is saved and survives a restart, and a refused change leaves nothing behind', async () => {
  const db = await readyDb();
  const store = new FinanceStore(db);
  await store.mutate(d => { F.deposit(d, 'mia', 'cash', 500, 'Birthday', '2026-11-25T08:00:00Z', 'a'); });
  const again = new FinanceStore(db);
  await again.load();
  assert.equal(F.balanceOf(again.data, 'mia').cash, 500);
  const before = JSON.stringify(store.data);
  await assert.rejects(() => store.mutate(d => { F.deposit(d, 'mia', 'cash', 100, '', '2026-11-25T08:00:00Z', 'a'); F.spend(d, 'mia', { cash: 99999 }, 'Too much', '2026-11-25T08:00:00Z', 'a'); }), /Not enough in Cash/);
  assert.equal(JSON.stringify(store.data), before);
});
