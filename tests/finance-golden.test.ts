// Replays the scenario recorded from the Home Assistant integration (tools/gen_golden_finance.py) through the TypeScript
// port and demands the same result, the same errors and the same data after every step.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as F from '../src/core/finance-logic.ts';
import { setIdGenerator } from '../src/core/chores-logic.ts';

type Step = { op: Record<string, any>; result?: unknown; error?: { code: string; message: string }; data: unknown };
const golden = JSON.parse(readFileSync(new URL('./golden/finance.json', import.meta.url), 'utf8')) as { steps: Step[] };
const plain = (v: unknown) => JSON.parse(JSON.stringify(v ?? null));
const NOW = '2026-11-25T08:00:00+00:00';

function run(data: F.FinanceData, op: Record<string, any>): unknown {
  const now = op.now ?? NOW;
  const by = op.by ?? 'p_adult';
  switch (op.op) {
    case 'deposit': return F.deposit(data, op.person, op.account, op.amount, op.note ?? '', now, by, op.kind ?? 'deposit', op.key ?? null, op.emoji ?? '');
    case 'spend': return F.spend(data, op.person, op.parts, op.note ?? '', now, by, op.emoji ?? '🛍️');
    case 'transfer': return F.transfer(data, op.person, op.src, op.dst, op.amount, now, by);
    case 'void': {
      const id = op.first_of ? (data.transactions.find(t => t.person_id === op.first_of)?.id ?? 'missing') : op.tx_id ? op.tx_id : op.nth < data.transactions.length ? data.transactions[op.nth].id : 'missing';
      return { voided: F.voidTransaction(data, id) };
    }
    case 'balances': return F.balances(data);
    case 'balance_of': return F.balanceOf(data, op.person);
    case 'visible': return F.visible(data, op.people ? new Set<string>(op.people) : null, op.limit ?? 300);
    case 'prune': F.prune(data, op.keep); return { ok: true };
  }
  throw new Error(`unknown op ${op.op}`);
}

test('the TypeScript finance rules match the Python original, step by step', () => {
  let n = 0;
  setIdGenerator(() => `tx${String(++n).padStart(4, '0')}`);
  const data = F.emptyFinance();
  golden.steps.forEach((step, i) => {
    const label = `step ${i}: ${JSON.stringify(step.op).slice(0, 160)}`;
    let result: unknown, error: { code: string; message: string } | undefined;
    try { result = run(data, structuredClone(step.op)); }
    catch (e) { if (e instanceof F.FinanceError) error = { code: e.code, message: e.message }; else throw e; }
    if (step.error) assert.deepEqual(error, step.error, `${label} (expected an error)`);
    else { assert.equal(error, undefined, `${label} (unexpected error ${error?.message})`); assert.deepEqual(plain(result), plain(step.result), `${label} (result)`); }
    assert.deepEqual(plain(data), plain(step.data), `${label} (data after)`);
  });
  setIdGenerator(null);
  assert.ok(golden.steps.length > 40);
});

test('amounts are read as people type them', () => {
  assert.equal(F.toCents('4.50'), 450);
  assert.equal(F.toCents('4,5'), 450);
  assert.equal(F.toCents('$12'), 1200);
  assert.equal(F.toCents('0.05'), 5);
  assert.equal(F.toCents('.5'), 50);
  assert.equal(F.toCents(''), null);
  assert.equal(F.toCents('abc'), null);
  assert.equal(F.toCents('99Sweets'), null);
  assert.equal(F.toCents('4 50'), null);
  assert.equal(F.toCents('  7.25 '), 725);
  assert.equal(F.toCents('€3,20'), 320);
  assert.equal(F.toCents('1.234'), null);
  assert.equal(F.toCents('.'), null);
  assert.equal(F.centsText(450), '4.50');
  assert.equal(F.centsText(5), '0.05');
});
