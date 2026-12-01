import assert from 'node:assert/strict';
import { test } from 'node:test';
import { emptyCalendar } from '../src/core/calendar-logic.ts';
import { agenda, dayEntries, forPerson, monthGrid, monthMarks } from '../src/core/calendar-view.ts';
import { emptyData } from '../src/core/chores-logic.ts';
import { calendarsFrom, haEventsFrom, parseEventCache } from '../src/core/ha-calendar.ts';

const names = calendarsFrom([
  { entity_id: 'calendar.work', attributes: { friendly_name: 'Work' } }, { entity_id: 'light.kitchen' },
  { entity_id: 'calendar.holidays', attributes: { friendly_name: 'Holidays' } }]);

test('only calendars are listed, by name', () => assert.deepEqual(names.map(c => c.name), ['Holidays', 'Work']));

test('all day events end the day before their end date, and long ones appear on each day', () => {
  const got = haEventsFrom({ 'calendar.holidays': { events: [{ start: '2026-12-25', end: '2026-12-27', summary: 'Christmas' }, { start: '2026-12-31', end: '2027-01-01', summary: 'Eve' }] } }, names, '2026-12-26', '2026-12-31');
  assert.deepEqual(got.map(e => [e.date, e.title, e.all_day, e.name]), [['2026-12-26', 'Christmas', true, 'Holidays'], ['2026-12-31', 'Eve', true, 'Holidays']]);
});

test('timed events keep their times; an empty or odd answer is nothing', () => {
  const got = haEventsFrom({ 'calendar.work': { events: [{ start: '2026-12-07T09:00:00', end: '2026-12-07T10:30:00', summary: 'Meeting', location: 'Office' }, { start: 'nonsense' }] } }, names, '2026-12-01', '2026-12-31');
  assert.deepEqual(got.map(e => [e.date, e.start_time, e.end_time, e.location]), [['2026-12-07', '09:00', '10:30', 'Office']]);
  assert.deepEqual(haEventsFrom(undefined, names, '2026-12-01', '2026-12-31'), []);
  assert.deepEqual(parseEventCache('rubbish'), { picks: [], events: [] });
});

test('picked calendars show on the family calendar; others and guests do not', () => {
  const cal = emptyCalendar();
  cal.settings.ha_calendars = ['calendar.holidays'];
  const ha = haEventsFrom({
    'calendar.holidays': { events: [{ start: '2026-12-25', end: '2026-12-26', summary: 'Christmas' }] },
    'calendar.work': { events: [{ start: '2026-12-25', end: '2026-12-26', summary: 'No longer picked' }] },
  }, names, '2026-12-01', '2026-12-31');
  const chores = emptyData();
  const day = dayEntries(cal, chores, '2026-12-25', null, ha);
  assert.deepEqual(day.map(e => (e.kind === 'ha' ? e.ha.title : e.kind)), ['Christmas']);
  assert.equal(forPerson(day, 'someone').length, 1);
  assert.equal(dayEntries(cal, chores, '2026-12-25', { id: 'g', role: 'guest' }, ha).length, 0);
  assert.equal(monthMarks(cal, chores, monthGrid('2026-12-01'), null, ha)['2026-12-25'].events, 1);
  assert.deepEqual(agenda(cal, '2026-12-20', 10, null, ha).map(a => a.day), ['2026-12-25']);
});
