import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../src/core/calendar-logic.ts';
import * as L from '../src/core/chores-logic.ts';
import { setIdGenerator } from '../src/core/chores-logic.ts';
import { DEFAULT_REMINDERS, dayWords, diffSchedule, parsePrefs, planReminders } from '../src/core/reminders.ts';

let n = 0;
const fresh = () => { n = 0; setIdGenerator(() => `id${++n}`); return { cal: C.emptyCalendar(), chores: L.emptyData() }; };
const at = (day: string, hh: number, mm: number) => { const [y, m, d] = day.split('-').map(Number); return new Date(y, m - 1, d, hh, mm); };
const NOW = at('2026-11-26', 9, 0);

test('a reminder is planned for each coming occurrence, at the right moment, with readable words', () => {
  const { cal, chores } = fresh();
  C.addEvent(cal, { title: 'Dentist', emoji: '🦷', date: '2026-11-26', all_day: false, start_time: '14:30', remind: 60, location: 'Main St' });
  C.addEvent(cal, { title: 'Birthday', date: '2026-11-28', remind: 1440 });          // all day, a day before: 08:00 on the 27th
  C.addEvent(cal, { title: 'No reminder', date: '2026-11-26', all_day: false, start_time: '15:00' });
  const plan = planReminders(cal, chores, DEFAULT_REMINDERS, NOW);
  assert.deepEqual(plan.map(p => [p.title, p.body, new Date(p.at).getHours(), new Date(p.at).getDate()]), [
    ['🦷 Dentist', 'Today at 14:30 · Main St', 13, 26],
    ['📌 Birthday', 'Tomorrow, all day', 8, 27],
  ]);
  assert.ok(plan.every(p => p.screen === 'calendar'));
});

test('a repeating event gets a reminder for every day in the next two weeks, and only those', () => {
  const { cal, chores } = fresh();
  C.addEvent(cal, { title: 'Swim', date: '2026-11-01', all_day: false, start_time: '16:00', remind: 0, repeat: { type: 'weekly', days: [3] } });   // Thursdays
  const plan = planReminders(cal, chores, DEFAULT_REMINDERS, NOW);
  assert.deepEqual(plan.map(p => new Date(p.at).getDate()), [26, 3]);
  assert.equal(planReminders(cal, chores, DEFAULT_REMINDERS, NOW, 30).length, 5);
});

test('reminders already fired, past, or switched off are left out', () => {
  const { cal, chores } = fresh();
  const ev = C.addEvent(cal, { title: 'Dentist', date: '2026-11-26', all_day: false, start_time: '14:30', remind: 60 });
  C.addEvent(cal, { title: 'Earlier', date: '2026-11-26', all_day: false, start_time: '08:00', remind: 0 });   // already gone off
  assert.equal(planReminders(cal, chores, DEFAULT_REMINDERS, NOW).length, 1);
  C.markReminded(cal, ev, '2026-11-26');                                                              // Home Assistant already told them
  assert.equal(planReminders(cal, chores, DEFAULT_REMINDERS, NOW).length, 0);
  C.addEvent(cal, { title: 'Later', date: '2026-11-27', all_day: false, start_time: '10:00', remind: 0 });
  assert.equal(planReminders(cal, chores, { on: false, people: [] }, NOW).length, 0);
});

test('chores remind at their due time unless done, and say what they are worth', () => {
  const { cal, chores } = fresh();
  chores.chores.push(L.cleanChore({ name: 'Feed pets', emoji: '🐶', points: 1, due_time: '17:30', remind: true }, '2026-11-02'));
  chores.chores.push(L.cleanChore({ name: 'Tidy room', points: 5, due_time: '18:00', remind: false }, '2026-11-02'));
  chores.chores.push(L.cleanChore({ name: 'Bins', points: 0, due_time: '19:00', remind: true, recurrence: { type: 'weekly', days: [3] } }, '2026-11-02'));
  const plan = planReminders(cal, chores, DEFAULT_REMINDERS, NOW, 2);
  assert.deepEqual(plan.map(p => [p.title, p.body, new Date(p.at).getDate()]), [
    ['🐶 Feed pets', 'Due now · 1 point', 26], ['✅ Bins', 'Due now', 26], ['🐶 Feed pets', 'Due now · 1 point', 27],
  ]);
  assert.ok(plan.every(p => p.screen === 'chores'));
  L.complete(chores, chores.chores[0].id, '2026-11-26', { id: 'a', role: 'adult' }, '2026-11-26T08:00:00Z');
  assert.equal(planReminders(cal, chores, DEFAULT_REMINDERS, NOW, 2).filter(p => p.title.includes('Feed')).length, 1, 'today is done, tomorrow still counts');
});

test('a phone can be set to remind about only some people', () => {
  const { cal, chores } = fresh();
  C.addEvent(cal, { title: 'Football', date: '2026-11-27', all_day: false, start_time: '10:00', remind: 0, people: ['mia'] });
  C.addEvent(cal, { title: 'Everyone', date: '2026-11-27', all_day: false, start_time: '11:00', remind: 0 });
  chores.chores.push(L.cleanChore({ name: 'Homework', points: 2, due_time: '16:00', remind: true, assignees: ['sam'] }, '2026-11-02'));
  const titles = (people: string[]) => planReminders(cal, chores, { on: true, people }, NOW, 3).map(p => p.title.replace(/^\S+ /, '')).sort().filter((t, i, all) => all.indexOf(t) === i);
  assert.deepEqual(titles([]), ['Everyone', 'Football', 'Homework']);
  assert.deepEqual(titles(['mia']), ['Everyone', 'Football']);
  assert.deepEqual(titles(['sam']), ['Everyone', 'Homework']);
});

test('the plan is capped, soonest first', () => {
  const { cal, chores } = fresh();
  C.addEvent(cal, { title: 'Daily', date: '2026-11-26', all_day: false, start_time: '20:00', remind: 0, repeat: { type: 'daily' } });
  const plan = planReminders(cal, chores, DEFAULT_REMINDERS, NOW, 14, 5);
  assert.deepEqual(plan.map(p => new Date(p.at).getDate()), [26, 27, 28, 29, 30]);
});

test('only what changed is cancelled or scheduled, and an edit replaces the old reminder', () => {
  const { cal, chores } = fresh();
  const ev = C.addEvent(cal, { title: 'Dentist', date: '2026-11-26', all_day: false, start_time: '14:30', remind: 60 });
  C.addEvent(cal, { title: 'Swim', date: '2026-11-27', all_day: false, start_time: '16:00', remind: 0 });
  const first = planReminders(cal, chores, DEFAULT_REMINDERS, NOW);
  const same = diffSchedule(first, first.map(p => p.id));
  assert.deepEqual([same.cancel, same.add], [[], []]);
  assert.equal(diffSchedule(first, []).add.length, 2);
  C.updateEvent(cal, ev.id, { title: 'Dentist (new)', start_time: '15:30' });
  const second = planReminders(cal, chores, DEFAULT_REMINDERS, NOW);
  const d = diffSchedule(second, first.map(p => p.id));
  assert.equal(d.cancel.length, 1);
  assert.equal(d.add.length, 1);
  assert.equal(d.add[0].title, '📌 Dentist (new)');
  assert.deepEqual(diffSchedule([], first.map(p => p.id)).cancel.length, 2);
});

test('words for days, and saved preferences that are damaged fall back to the default', () => {
  assert.equal(dayWords('2026-11-26', '2026-11-26'), 'Today');
  assert.equal(dayWords('2026-11-27', '2026-11-26'), 'Tomorrow');
  assert.equal(dayWords('2026-12-04', '2026-11-26'), 'Fri 4 Dec');
  assert.deepEqual(parsePrefs(null), DEFAULT_REMINDERS);
  assert.deepEqual(parsePrefs('not json'), DEFAULT_REMINDERS);
  assert.deepEqual(parsePrefs('{"on":false,"people":["a",3]}'), { on: false, people: ['a'] });
});
