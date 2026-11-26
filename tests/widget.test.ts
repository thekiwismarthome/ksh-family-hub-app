import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../src/core/calendar-logic.ts';
import * as L from '../src/core/chores-logic.ts';
import { setIdGenerator } from '../src/core/chores-logic.ts';
import { todaySummary } from '../src/core/widget-summary.ts';

let n = 0;
const fresh = () => { n = 0; setIdGenerator(() => `id${++n}`); return { cal: C.emptyCalendar(), chores: L.emptyData() }; };

test('the widget lists today: what is still to do first, in time order, and counts what is left', () => {
  const { cal, chores } = fresh();
  C.addEvent(cal, { title: 'Dentist', emoji: '🦷', date: '2026-11-26', all_day: false, start_time: '14:30' });
  C.addEvent(cal, { title: 'Birthday', emoji: '🎂', date: '2026-11-26' });
  C.addEvent(cal, { title: 'Tomorrow', date: '2026-11-27' });
  chores.chores.push(L.cleanChore({ name: 'Feed pets', emoji: '🐶', points: 1, due_time: '07:30' }, '2026-11-02'));
  chores.chores.push(L.cleanChore({ name: 'Tidy', emoji: '🧹', points: 1 }, '2026-11-02'));
  L.complete(chores, chores.chores[0].id, '2026-11-26', { id: 'a', role: 'adult' }, '2026-11-26T08:00:00Z');
  const w = todaySummary(cal, chores, '2026-11-26');
  assert.equal(w.heading, 'Thu 26 Nov');
  assert.deepEqual(w.rows.map(r => [r.title, r.time, r.done]), [['Birthday', '', false], ['Tidy', '', false], ['Dentist', '14:30', false], ['Feed pets', '07:30', true]]);
  assert.equal(w.summary, '2 events · 1 chore to do');
  assert.equal(w.more, 0);
});

test('an empty day, a day with every chore done, and a long day', () => {
  const { cal, chores } = fresh();
  assert.deepEqual(todaySummary(cal, chores, '2026-11-26'), { heading: 'Thu 26 Nov', summary: 'Nothing planned', rows: [], more: 0 });
  chores.chores.push(L.cleanChore({ name: 'Feed pets', points: 1 }, '2026-11-02'));
  L.complete(chores, chores.chores[0].id, '2026-11-26', { id: 'a', role: 'adult' }, '2026-11-26T08:00:00Z');
  assert.equal(todaySummary(cal, chores, '2026-11-26').summary, 'Chores all done');
  for (let i = 0; i < 7; i++) C.addEvent(cal, { title: `E${i}`, date: '2026-11-26', all_day: false, start_time: `1${i}:00` });
  const w = todaySummary(cal, chores, '2026-11-26', 5);
  assert.equal(w.rows.length, 5);
  assert.equal(w.more, 3);
});
