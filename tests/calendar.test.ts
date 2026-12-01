import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readyDb } from './helpers.ts';
import { CalendarStore } from '../src/core/calendar-store.ts';
import * as C from '../src/core/calendar-logic.ts';
import * as V from '../src/core/calendar-view.ts';
import * as L from '../src/core/chores-logic.ts';
import { setIdGenerator } from '../src/core/chores-logic.ts';

const adult = { id: 'a', role: 'adult' };
const kid = { id: 'k', role: 'child' };
const guest = { id: 'g', role: 'guest' };

let n = 0;
const fresh = () => { n = 0; setIdGenerator(() => `id${++n}`); return C.emptyCalendar(); };

test('the month grid has whole weeks, Monday first, and the right number of rows', () => {
  const nov = V.monthGrid('2026-11-25');                     // 1 Nov 2026 is a Sunday
  assert.equal(nov[0][0], '2026-10-26');
  assert.equal(nov[0][6], '2026-11-01');
  assert.equal(nov.length, 6);                               // Sunday the 1st pushes the 30th into a sixth row
  assert.deepEqual(nov[5].slice(0, 2), ['2026-11-30', '2026-12-01']);
  const jun = V.monthGrid('2026-06-10');                     // 1 Jun 2026 is a Monday, 30 days: five rows
  assert.equal(jun.length, 5);
  assert.equal(jun[4][6], '2026-07-05');
  const feb = V.monthGrid('2027-02-10');                     // 1 Feb 2027 is a Monday and it has 28 days: exactly four rows
  assert.equal(feb.length, 4);
  assert.equal(feb[0][0], '2027-02-01');
  const aug = V.monthGrid('2026-08-10');                     // 1 Aug 2026 is a Saturday, 31 days: six rows
  assert.equal(aug.length, 6);
  for (const w of [nov, feb, aug, jun]) for (const week of w) assert.equal(week.length, 7);
});

test('months step forwards and back across a year', () => {
  assert.equal(V.addMonths('2026-12-15', 1), '2027-01-01');
  assert.equal(V.addMonths('2026-01-31', -1), '2025-12-01');
  assert.equal(V.addMonths('2026-03-05', 0), '2026-03-01');
  assert.equal(V.addMonths('2026-03-05', 24), '2028-03-01');
  assert.equal(V.monthTitle('2026-11-25'), 'November 2026');
});

test('a day shows its events in time order, then the chores due, and guests only see their own events', () => {
  const cal = fresh();
  C.addEvent(cal, { title: 'Dentist', date: '2026-11-26', all_day: false, start_time: '14:30', category: 'medical' });
  C.addEvent(cal, { title: 'Birthday', date: '2026-11-26', category: 'birthday' });
  C.addEvent(cal, { title: 'Gran visit', date: '2026-11-26', all_day: false, start_time: '09:00', people: ['g'] });
  const chores = L.emptyData();
  chores.chores.push(L.cleanChore({ name: 'Make bed', assignees: ['k'], due_time: '07:30' }, '2026-11-01'));
  chores.chores.push(L.cleanChore({ name: 'Bins', assignees: ['a'] }, '2026-11-01'));

  const names = (es: V.Entry[]) => es.map(e => (e.kind === 'event' ? e.occ.title : e.kind === 'ha' ? e.ha.title : `chore:${e.chore.name}`));
  assert.deepEqual(names(V.dayEntries(cal, chores, '2026-11-26', adult)), ['Birthday', 'Gran visit', 'Dentist', 'chore:Make bed', 'chore:Bins'], 'chores with a due time come first');
  assert.deepEqual(names(V.dayEntries(cal, chores, '2026-11-26', kid)), ['Birthday', 'Gran visit', 'Dentist', 'chore:Make bed'], 'a child sees their own chores');
  assert.deepEqual(names(V.dayEntries(cal, chores, '2026-11-26', guest)), ['Gran visit']);

  cal.settings.show_chores = false;
  assert.deepEqual(names(V.dayEntries(cal, chores, '2026-11-26', adult)), ['Birthday', 'Gran visit', 'Dentist']);
});

test('the month marks count events and chores per day and keep a few distinct colours', () => {
  const cal = fresh();
  for (const t of ['a', 'b', 'c', 'd', 'e']) C.addEvent(cal, { title: t, date: '2026-11-10', category: (['school', 'sport', 'medical', 'family', 'school'] as const)[t.charCodeAt(0) - 97] });
  C.addEvent(cal, { title: 'Out of the grid', date: '2027-03-01' });
  const chores = L.emptyData();
  chores.chores.push(L.cleanChore({ name: 'Bins', recurrence: { type: 'once', date: '2026-11-12' } }, '2026-11-01'));
  const marks = V.monthMarks(cal, chores, V.monthGrid('2026-11-01'), adult);
  assert.equal(marks['2026-11-10'].events, 5);
  assert.equal(marks['2026-11-10'].colours.length, 3);
  assert.equal(new Set(marks['2026-11-10'].colours).size, 3);
  assert.equal(marks['2026-11-12'].chores, 1);
  assert.equal(marks['2027-03-01'], undefined);
});

test('the agenda lists only days that have something, in order', () => {
  const cal = fresh();
  C.addEvent(cal, { title: 'Later', date: '2026-12-10' });
  C.addEvent(cal, { title: 'Soon', date: '2026-11-27', all_day: false, start_time: '08:00' });
  C.addEvent(cal, { title: 'Daily', date: '2026-11-25', repeat: { type: 'daily', until: '2026-11-26' } });
  const a = V.agenda(cal, '2026-11-25', 30, adult);
  assert.deepEqual(a.map(d => d.day), ['2026-11-25', '2026-11-26', '2026-11-27', '2026-12-10']);
  assert.equal(V.agenda(cal, '2026-11-25', 3, adult).length, 3);
});

test('a date can be moved by days, months and years without landing on a day that does not exist', () => {
  assert.equal(V.shiftDay('2026-01-31', 'month', 1), '2026-02-28');
  assert.equal(V.shiftDay('2026-03-31', 'month', -1), '2026-02-28');
  assert.equal(V.shiftDay('2024-02-29', 'year', 1), '2025-02-28');
  assert.equal(V.shiftDay('2024-02-29', 'year', 4), '2028-02-29');
  assert.equal(V.shiftDay('2026-12-31', 'day', 1), '2027-01-01');
  assert.equal(V.shiftDay('2026-12-15', 'month', 1), '2027-01-15');
  assert.equal(V.shiftDay('2026-01-15', 'month', -1), '2025-12-15');
  assert.equal(V.shiftDay('2026-11-25', 'year', -10), '2016-11-25');
});

test('times and spans read naturally', () => {
  assert.equal(V.timeText({ all_day: true, start_time: null, end_time: null }), 'All day');
  assert.equal(V.timeText({ all_day: false, start_time: '14:30', end_time: null }), '14:30');
  assert.equal(V.timeText({ all_day: false, start_time: '14:30', end_time: '15:30' }), '14:30–15:30');
  assert.equal(V.spanText({ date: '2026-12-04', end_date: '2026-12-07', occurs: '2026-12-05' }), 'Day 2 of 4');
  assert.equal(V.spanText({ date: '2026-12-04', end_date: null, occurs: '2026-12-04' }), '');
  assert.equal(V.remindText(null), 'No reminder');
  assert.equal(V.remindText(0), 'At the time');
  assert.equal(V.remindText(15), '15 min before');
  assert.equal(V.remindText(60), '1 hour before');
  assert.equal(V.remindText(180), '3 hours before');
  assert.equal(V.remindText(2880), '2 days before');
});

test('reminders fire once, at the right time on the phone clock', () => {
  const cal = fresh();
  const timed = C.addEvent(cal, { title: 'Dentist', date: '2026-11-26', all_day: false, start_time: '14:30', remind: 60 });
  const allDay = C.addEvent(cal, { title: 'Birthday', date: '2026-11-27', remind: 1440 });
  const sameDay = C.addEvent(cal, { title: 'Bins', date: '2026-11-27', remind: 0 });
  C.addEvent(cal, { title: 'No reminder', date: '2026-11-26', all_day: false, start_time: '14:30' });
  const at = (day: string, hh: number, mm: number) => { const [y, m, d] = day.split('-').map(Number); return new Date(y, m - 1, d, hh, mm); };

  assert.deepEqual(C.dueReminders(cal, at('2026-11-26', 13, 0)).map(r => r.event.title), []);
  const due = C.dueReminders(cal, at('2026-11-26', 13, 31));
  assert.deepEqual(due.map(r => [r.event.id, r.day]), [[timed.id, '2026-11-26']]);
  assert.deepEqual(C.dueReminders(cal, at('2026-11-26', 13, 31)).length, 1, 'still due until it is marked');
  C.markReminded(cal, timed, '2026-11-26');
  assert.deepEqual(C.dueReminders(cal, at('2026-11-26', 13, 31)), []);
  assert.deepEqual(C.dueReminders(cal, at('2026-11-26', 14, 0)), [], 'the 15 minute window has not been missed yet but it is already marked');
  // an all day event with a day-before reminder fires at 08:00 the day before; one with "at the time" fires at 08:00 that day
  assert.deepEqual(C.dueReminders(cal, at('2026-11-26', 8, 5)).map(r => r.event.id), [allDay.id]);
  assert.deepEqual(C.dueReminders(cal, at('2026-11-27', 8, 5)).map(r => r.event.id), [sameDay.id]);
  // missed by more than the window: not fired
  assert.deepEqual(C.dueReminders(cal, at('2026-11-26', 9, 0)), []);
});

test('old reminder marks are cleaned up', () => {
  const cal = fresh();
  cal.reminded = { 'x:2026-11-01': true, 'y:2026-11-20': true };
  C.prune(cal, '2026-11-25');
  assert.deepEqual(Object.keys(cal.reminded), ['y:2026-11-20']);
});

test('events are saved, survive a restart, and a mistake changes nothing', async () => {
  const db = await readyDb();
  const store = new CalendarStore(db);
  await store.mutate(d => { C.addEvent(d, { title: 'Swim', date: '2026-11-28', all_day: false, start_time: '10:00' }); });
  const again = new CalendarStore(db);
  await again.load();
  assert.equal(again.data.events.length, 1);
  assert.equal(again.data.settings.show_chores, true);
  const before = JSON.stringify(store.data);
  await assert.rejects(() => store.mutate(d => { C.addEvent(d, { title: 'Fine', date: '2026-11-28' }); C.addEvent(d, { title: '', date: '2026-11-28' }); }), /title/);
  assert.equal(JSON.stringify(store.data), before);
  await assert.rejects(() => store.mutate(d => C.updateEvent(d, 'nope', { title: 'x' })), (e: C.CalendarError) => e.code === 'not_found');
});
