// Replays the scenario recorded from the Home Assistant integration (tools/gen_golden_calendar.py) through the TypeScript
// port and demands the same result, the same errors and the same data after every step.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as C from '../src/core/calendar-logic.ts';
import { setIdGenerator } from '../src/core/chores-logic.ts';

type Step = { op: Record<string, any>; result?: unknown; error?: { code: string; message: string }; data: unknown };
const golden = JSON.parse(readFileSync(new URL('./golden/calendar.json', import.meta.url), 'utf8')) as { people: Record<string, { id: string; role: string }>; steps: Step[] };
const plain = (v: unknown) => JSON.parse(JSON.stringify(v ?? null));

function run(data: C.CalendarData, op: Record<string, any>): unknown {
  const byTitle = (title: string) => data.events.find(e => e.title === title);
  switch (op.op) {
    case 'add': return { event: C.addEvent(data, op.raw) };
    case 'update': {
      const old = byTitle(op.title);
      if (!old) throw new C.CalendarError('That event no longer exists', 'not_found');
      return { event: C.updateEvent(data, old.id, op.raw) };
    }
    case 'delete': C.deleteEvent(data, byTitle(op.title)?.id ?? 'missing'); return { deleted: true };
    case 'expand': return C.expand(data, op.start, op.end, op.person ? golden.people[op.person] : null);
    case 'occurs': { const ev = byTitle(op.title)!; return op.days.map((d: string) => C.occursOn(ev, d)); }
    case 'settings': data.settings = C.cleanSettings(op.raw, data.settings); return { settings: data.settings };
    case 'remind': data.reminded[op.key] = true; return { ok: true };
    case 'prune': C.prune(data, op.today, op.keep ?? 14); return { ok: true };
  }
  throw new Error(`unknown op ${op.op}`);
}

test('the TypeScript calendar rules match the Python original, step by step', () => {
  let n = 0;
  setIdGenerator(() => `ev${String(++n).padStart(4, '0')}`);
  const data = C.emptyCalendar();
  golden.steps.forEach((step, i) => {
    const label = `step ${i}: ${JSON.stringify(step.op).slice(0, 160)}`;
    let result: unknown, error: { code: string; message: string } | undefined;
    try { result = run(data, structuredClone(step.op)); }
    catch (e) { if (e instanceof C.CalendarError) error = { code: e.code, message: e.message }; else throw e; }
    if (step.error) assert.deepEqual(error, step.error, `${label} (expected an error)`);
    else { assert.equal(error, undefined, `${label} (unexpected error ${error?.message})`); assert.deepEqual(plain(result), plain(step.result), `${label} (result)`); }
    assert.deepEqual(plain(data), plain(step.data), `${label} (data after)`);
  });
  setIdGenerator(null);
  assert.ok(golden.steps.length > 50);
});
