import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { setSeasonal, seasonalState, emptyData } from '../src/core/chores-logic.ts';
import { addDays } from '../src/core/dates.ts';
import { SEASONAL_JOBS } from '../src/core/hub-lists.generated.ts';
import * as S from '../src/core/seasonal.ts';

const hubFile = resolve('../ksh-family-hub/src/modules/chores/seasonal.js');

test('seasonal jobs give the same answers as the hub, in both hemispheres, all year', { skip: !existsSync(hubFile) }, async () => {
  const copy = join(mkdtempSync(join(tmpdir(), 'ksh-seasonal-')), 'seasonal.mjs');
  copyFileSync(hubFile, copy);
  const hub = await import(pathToFileURL(copy).href);
  assert.deepEqual(SEASONAL_JOBS, hub.SEASONAL_JOBS, 'run node tools/import-chore-lists.mjs');
  const handled = { 'plant-garlic': { how: 'added' as const, on: '2026-06-06' }, watering: { how: 'skipped' as const, on: '2026-12-01' } };
  for (let n = 0; n < 400; n += 3) {
    const day = addDays('2026-10-01', n);
    assert.equal(S.comingWeekend(day), hub.comingWeekend(day), day);
    for (const north of [false, true]) {
      assert.deepEqual(S.suggestions(handled, day, north), hub.suggestions(handled, day, north), `${day} ${north}`);
      assert.deepEqual(S.bySeason(day, north), hub.bySeason(day, north));
      for (const job of S.jobsFor(north)) assert.equal(S.nextDate(job.months, day), hub.nextDate(job.months, day), `${job.id} ${day}`);
    }
  }
});

test('the hemisphere comes from Home Assistant, else from the region', () => {
  assert.equal(S.isNorth(-36.8, 'US'), false);
  assert.equal(S.isNorth(51.5, 'NZ'), true);
  assert.equal(S.isNorth(null, 'NZ'), false);
  assert.equal(S.isNorth(null, 'GB'), true);
});

test('adding, skipping, forgetting and switching off suggestions', () => {
  const d = emptyData();
  assert.deepEqual(seasonalState(d), { enabled: true, handled: {} });
  setSeasonal(d, '2026-12-01', { itemId: 'watering', how: 'added', on: '2026-12-05' });
  setSeasonal(d, '2026-12-01', { itemId: 'clean-bbq', how: 'skipped' });
  assert.deepEqual(d.seasonal, { enabled: true, handled: { watering: { how: 'added', on: '2026-12-05' }, 'clean-bbq': { how: 'skipped', on: '2026-12-01' } } });
  setSeasonal(d, '2026-12-01', { itemId: 'watering', how: null });
  setSeasonal(d, '2026-12-01', { enabled: false });
  assert.deepEqual(d.seasonal, { enabled: false, handled: { 'clean-bbq': { how: 'skipped', on: '2026-12-01' } } });
  assert.throws(() => setSeasonal(d, '2026-12-01', { itemId: 'No Spaces', how: 'added' }));
});
