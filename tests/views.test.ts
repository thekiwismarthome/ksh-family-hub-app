import assert from 'node:assert/strict';
import { test } from 'node:test';
import { forPerson, weekTitle, type Entry } from '../src/core/calendar-view.ts';
import { recurrenceText, repeatText, routineCards } from '../src/core/chores-view.ts';
import { quantityStep, removesItem } from '../src/core/shopping-view.ts';

test('quantity steps match the hub: 50 at a time for grams and millilitres, and the last step removes', () => {
  assert.equal(quantityStep({ quantity: 500, unit: 'g' }), 50);
  assert.equal(quantityStep({ quantity: 750, unit: 'mL' }), 50);
  assert.equal(quantityStep({ quantity: 20, unit: 'g' }), 1);
  assert.equal(quantityStep({ quantity: 3, unit: 'ea' }), 1);
  assert.equal(removesItem({ quantity: 50, unit: 'g' }), true);
  assert.equal(removesItem({ quantity: 100, unit: 'g' }), false);
  assert.equal(removesItem({ quantity: 1, unit: 'ea' }), true);
  assert.equal(removesItem({ quantity: 2, unit: 'ea' }), false);
});

test('the calendar can show one person: their events, everyone’s events and the chores they can do', () => {
  const event = (people: string[]) => ({ kind: 'event', occ: { people } }) as unknown as Entry;
  const chore = (assignees: string[]) => ({ kind: 'chore', chore: { assignees } }) as unknown as Entry;
  const all = [event([]), event(['a']), event(['b']), chore([]), chore(['a']), chore(['b'])];
  assert.deepEqual(forPerson(all, 'a'), [all[0], all[1], all[3], all[4]]);
  assert.deepEqual(forPerson(all, null), all);
});

test('week titles', () => {
  assert.equal(weekTitle('2026-12-09'), '7 – 13 Dec 2026');
  assert.equal(weekTitle('2026-12-01'), '30 Nov – 6 Dec 2026');
  assert.equal(weekTitle('2027-01-01'), '28 Dec 2026 – 3 Jan 2027');
});

test('how often a chore comes round, in words', () => {
  assert.equal(repeatText({ type: 'daily' }), 'Every day');
  assert.equal(repeatText({ type: 'weekly', days: [4, 0] }), 'Weekly on Mon, Fri');
  assert.equal(repeatText({ type: 'weekly', days: [5, 6], any: true }), 'Once each week, any of the weekend');
  assert.equal(repeatText({ type: 'once', date: '2026-12-05' }), 'Once, on 2026-12-05');
  assert.equal(repeatText({ type: 'custom', every: 2, unit: 'week', start: '2026-12-01', days: [1] }), 'Every 2 weeks on Tue');
  assert.equal(repeatText({ type: 'custom', every: 1, unit: 'month', start: '2026-12-01' }), 'Every month');
});

test('how the chore list says how often, in the hub’s words', () => {
  assert.equal(recurrenceText({ type: 'daily' }), 'Daily');
  assert.equal(recurrenceText({ type: 'weekly', days: [0, 4] }), 'Weekly: Mon, Fri');
  assert.equal(recurrenceText({ type: 'weekly', days: [5, 6], any: true }), 'Once each weekend');
  assert.equal(recurrenceText({ type: 'weekly', days: [1, 3], any: true }), 'Once a week, any of: Tue, Thu');
  assert.equal(recurrenceText({ type: 'once', date: '2026-12-05' }), 'Once, 2026-12-05');
  assert.equal(recurrenceText({ type: 'custom', every: 2, unit: 'week', start: '2026-12-01', days: [1] }), 'Every 2 weeks: Tue');
  assert.equal(recurrenceText({ type: 'custom', every: 1, unit: 'month', start: '2026-12-01' }), 'Every month');
});

test('a routine with no steps on a day is left off Today but kept for the Routines tab, so it can still be edited', () => {
  const person = { id: 'p1', name: 'Mia', preferredName: '', emoji: '🙂', color: '#fff', role: 'child' } as never;
  const data = {
    routines: [{ id: 'r1', name: 'Swim bag', emoji: '🏊', kind: 'custom', points: 2, assignees: ['p1'], active: true, steps: [{ id: 's1', text: 'Pack', emoji: '', days: [1] }] }],
    runs: {},
  } as never;
  const wednesday = '2026-12-16';
  assert.equal(routineCards(data, [person], wednesday, null).length, 0);
  const all = routineCards(data, [person], wednesday, null, true);
  assert.equal(all.length, 1);
  assert.equal(all[0].steps.length, 0);
});
