// Replays the scenario recorded from the Home Assistant integration (tools/gen_golden.py) through the TypeScript port and
// demands the same result, the same errors and the same data after every step.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as L from '../src/core/chores-logic.ts';

type Step = { op: Record<string, any>; result?: unknown; error?: { code: string; message: string }; data: unknown };
const golden = JSON.parse(readFileSync(new URL('./golden/chores.json', import.meta.url), 'utf8')) as { people: Record<string, L.Actor>; steps: Step[] };
const plain = (v: unknown) => JSON.parse(JSON.stringify(v ?? null));

function run(data: L.ChoresData, op: Record<string, any>): unknown {
  const a = golden.people[op.actor];
  const now = op.now ?? '2026-11-25T08:00:00+00:00';
  const byName = <T extends Record<string, any>>(items: T[], name: string, key = 'name') => items.find(i => i[key] === name)!;
  const redId = (n: number) => (n < data.redemptions.length ? data.redemptions[n].id : 'missing-request');
  switch (op.op) {
    case 'add_chore': { const c = L.cleanChore(op.raw, op.today); data.chores.push(c); return { chore: c }; }
    case 'update_chore': { const old = byName(data.chores, op.name); Object.assign(old, L.cleanChore(op.raw, op.today, old)); return { chore: old }; }
    case 'add_routine': { const r = L.cleanRoutine(op.raw); data.routines.push(r); return { routine: r }; }
    case 'add_reward': { const r = L.cleanReward(op.raw); data.rewards.push(r); return { reward: r }; }
    case 'complete': return L.complete(data, byName(data.chores, op.chore).id, op.day, a, now);
    case 'approve': return L.approve(data, byName(data.chores, op.chore).id, op.day, a, now);
    case 'reject': return L.reject(data, byName(data.chores, op.chore).id, op.day, a, op.note ?? '');
    case 'reopen': return L.reopen(data, byName(data.chores, op.chore).id, op.day, a, now);
    case 'routine_step': {
      const r = byName(data.routines, op.routine);
      const step = r.steps.find(x => x.text === op.step) ?? { id: 'missing-step' };
      return L.routineStep(data, r.id, op.day, a, step.id, op.done, now, op.target ? golden.people[op.target] : null);
    }
    case 'request_reward': return L.requestReward(data, byName(data.rewards, op.reward).id, a, now);
    case 'approve_red': return L.approveRedemption(data, redId(op.nth), a, now);
    case 'decline_red': return L.declineRedemption(data, redId(op.nth), a, now);
    case 'cancel_red': return L.cancelRedemption(data, redId(op.nth), a);
    case 'adjust': L.adjustPoints(data, golden.people[op.person].id, op.points, op.reason ?? '', now); return { ok: true };
    case 'set_celebration': L.setCelebration(data, golden.people[op.person].id, op.style); return { ok: true };
    case 'pocket_set': { const pid = golden.people[op.person].id; data.pocket[pid] = L.cleanPocket(op.raw, data.pocket[pid], op.today); return { pocket: data.pocket[pid] }; }
    case 'pocket_due_apply': { const res = L.pocketDue(data, op.today); L.pocketApply(data, res); return res; }
    case 'day_items': return L.dayItems(data, op.day);
    case 'overdue': return L.overdueItems(data, op.today);
    case 'range': return L.rangeItems(data, op.start, op.end);
    case 'pending': return L.pending(data);
    case 'day_runs': return L.dayRuns(data, op.day);
    case 'balances': return L.balances(data);
    case 'history': return L.history(data);
    case 'free_points': return { free: L.freePoints(data, golden.people[op.person].id) };
    case 'pocket_progress': return L.pocketProgress(data, op.today);
    case 'prune': L.prune(data, op.today, op.keep ?? 120); return { ok: true };
    case 'steps_for_day': return L.stepsForDay(byName(data.routines, op.routine), op.day).map(s => s.text);
  }
  throw new Error(`unknown op ${op.op}`);
}

test('the TypeScript chores rules match the Python original, step by step', () => {
  let n = 0;
  L.setIdGenerator(() => `id${String(++n).padStart(4, '0')}`);
  const data = L.emptyData();
  golden.steps.forEach((step, i) => {
    const label = `step ${i}: ${JSON.stringify(step.op)}`;
    let result: unknown, error: { code: string; message: string } | undefined;
    try { result = run(data, structuredClone(step.op)); }
    catch (e) { if (e instanceof L.ChoreError) error = { code: e.code, message: e.message }; else throw e; }
    if (step.error) assert.deepEqual(error, step.error, `${label} (expected an error)`);
    else { assert.equal(error, undefined, `${label} (unexpected error ${error?.message})`); assert.deepEqual(plain(result), plain(step.result), `${label} (result)`); }
    assert.deepEqual(plain(data), plain(step.data), `${label} (data after)`);
  });
  L.setIdGenerator(null);
  assert.ok(golden.steps.length > 100);
});
