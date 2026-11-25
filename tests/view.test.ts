import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../src/core/chores-logic.ts';
import { choreRows, dayView, routineCards, standings, waitingForAdult, dayLabel } from '../src/core/chores-view.ts';
import type { Person } from '../src/core/people.ts';

const P = (id: string, role: Person['role'], name = id): Person => ({ id, name, preferredName: '', emoji: '🙂', color: '#fff', role, photo: null, hasPin: false, notify: null });
const people = [P('adult', 'adult'), P('kid', 'child'), P('kid2', 'child'), P('gran', 'guest')];
const adult = { id: 'adult', role: 'adult' }, kid = { id: 'kid', role: 'child' };
const TODAY = '2026-11-25';

function setup() {
  const d = L.emptyData();
  d.chores.push(L.cleanChore({ name: 'Make bed', assignees: ['kid'], due_time: '07:30', points: 2 }, '2026-11-02'));
  d.chores.push(L.cleanChore({ name: 'Feed pets', assignees: [], due_time: '17:30', points: 3 }, '2026-11-02'));
  d.chores.push(L.cleanChore({ name: 'Homework', assignees: ['kid2'], points: 1 }, '2026-11-02'));
  d.routines.push(L.cleanRoutine({ name: 'Morning', points: 3, assignees: ['kid', 'kid2'], steps: [{ text: 'Dress' }, { text: 'Teeth' }] }));
  d.routines.push(L.cleanRoutine({ name: 'Bedtime', points: 2, assignees: [], steps: [{ text: 'Read' }] }));
  return d;
}

test('a person sees their chores and the ones for anyone, in time order', () => {
  const d = setup();
  assert.deepEqual(choreRows(d, TODAY, 'kid', kid).map(r => r.chore.name).sort(), ['Feed pets', 'Make bed']);
  assert.deepEqual(choreRows(d, TODAY, null, kid).length, 3);
  const v = dayView(d, TODAY, TODAY, 'kid', kid);
  assert.deepEqual(v.todo.map(r => r.chore.name), ['Make bed', 'Feed pets']);
  assert.equal(choreRows(d, TODAY, null, kid).find(r => r.chore.name === 'Homework')!.canDo, false);   // someone else's
  assert.equal(choreRows(d, TODAY, null, adult).find(r => r.chore.name === 'Homework')!.canDo, true);
});

test('chores move from to do, to waiting, to done', () => {
  const d = setup();
  const id = d.chores[0].id;
  L.complete(d, id, TODAY, kid, 't1');
  assert.deepEqual(dayView(d, TODAY, TODAY, 'kid', kid).waiting.map(r => r.chore.name), ['Make bed']);
  L.approve(d, id, TODAY, adult, 't2');
  const v = dayView(d, TODAY, TODAY, 'kid', kid);
  assert.deepEqual(v.done.map(r => r.chore.name), ['Make bed']);
  assert.deepEqual(v.waiting, []);
  L.reopen(d, id, TODAY, adult, 't3');
  assert.deepEqual(dayView(d, TODAY, TODAY, 'kid', kid).todo.map(r => r.chore.name), ['Make bed', 'Feed pets']);
});

test('a rejected chore goes back to the to do list', () => {
  const d = setup();
  const id = d.chores[0].id;
  L.complete(d, id, TODAY, kid, 't1');
  L.reject(d, id, TODAY, adult, 'again please');
  const v = dayView(d, TODAY, TODAY, 'kid', kid);
  assert.equal(v.todo[0].item.status, 'rejected');
  assert.equal(v.todo[0].item.note, 'again please');
});

test('overdue chores show only on today, newest first', () => {
  const d = setup();
  const today = dayView(d, TODAY, TODAY, 'kid', kid);
  assert.ok(today.overdue.length > 0);
  assert.ok(today.overdue.every(r => r.item.date < TODAY));
  assert.deepEqual(dayView(d, '2026-11-24', TODAY, 'kid', kid).overdue, []);
  assert.ok(today.overdue[0].item.date >= today.overdue[today.overdue.length - 1].item.date);
});

test('routines get a card for each person, and "anyone" means every non-guest', () => {
  const d = setup();
  const all = routineCards(d, people, TODAY, null);
  assert.deepEqual(all.filter(c => c.routine.name === 'Morning').map(c => c.person.id), ['kid', 'kid2']);
  assert.deepEqual(all.filter(c => c.routine.name === 'Bedtime').map(c => c.person.id), ['adult', 'kid', 'kid2']);   // not the guest
  assert.deepEqual(routineCards(d, people, TODAY, 'kid2').map(c => c.routine.name), ['Morning', 'Bedtime']);
  const r = d.routines[0];
  L.routineStep(d, r.id, TODAY, kid, r.steps[0].id, true, 't');
  const card = routineCards(d, people, TODAY, 'kid').find(c => c.routine.name === 'Morning')!;
  assert.equal(card.doneCount, 1);
  assert.equal(card.completed, false);
  L.routineStep(d, r.id, TODAY, kid, r.steps[1].id, true, 't');
  assert.equal(routineCards(d, people, TODAY, 'kid').find(c => c.routine.name === 'Morning')!.completed, true);
});

test('a routine with no steps that day, or switched off, has no card', () => {
  const d = setup();
  d.routines.push(L.cleanRoutine({ name: 'Wed only', points: 1, steps: [{ text: 'Sports kit', days: [2] }] }));
  assert.ok(routineCards(d, people, TODAY, 'kid').some(c => c.routine.name === 'Wed only'));      // 25 Nov 2026 is a Wednesday
  assert.ok(!routineCards(d, people, '2026-11-26', 'kid').some(c => c.routine.name === 'Wed only'));
  d.routines[0].active = false;
  assert.ok(!routineCards(d, people, TODAY, 'kid').some(c => c.routine.name === 'Morning'));
});

test('standings list everyone but guests, most points first, with what they can still spend', () => {
  const d = setup();
  L.adjustPoints(d, 'kid', 20, 'bonus', 't');
  L.adjustPoints(d, 'kid2', 5, 'bonus', 't');
  d.rewards.push(L.cleanReward({ name: 'Ice cream', cost: 8 }));
  L.requestReward(d, d.rewards[0].id, kid, 't');
  const s = standings(d, people);
  assert.deepEqual(s.map(x => x.person.id), ['kid', 'kid2', 'adult']);
  assert.deepEqual([s[0].points, s[0].free], [20, 12]);
  assert.equal(waitingForAdult(d).rewards.length, 1);
});

test('day labels', () => {
  assert.equal(dayLabel('2026-11-25', TODAY), 'Today');
  assert.equal(dayLabel('2026-11-26', TODAY), 'Tomorrow');
  assert.equal(dayLabel('2026-11-24', TODAY), 'Yesterday');
});

import { searchEmoji } from '../src/core/emoji-search.ts';
test('emoji search finds things by what they are called', () => {
  const plain = (list: string[]) => list.map(e => e.replace(/\uFE0F/g, ''));
  assert.ok(plain(searchEmoji('swim')).includes('🏊'));
  assert.ok(plain(searchEmoji('swimming lessons')).includes('🏊'));
  assert.ok(plain(searchEmoji('bin')).includes('🗑'));
  assert.ok(searchEmoji('dentist').length > 0);
  assert.deepEqual(searchEmoji('   '), []);
  assert.deepEqual(searchEmoji('qqqzzz'), []);
  assert.ok(searchEmoji('face', 5).length === 5);
});

import { formatTime } from '../src/core/chores-view.ts';
test('a time is shown as 17:30 while it is typed', () => {
  assert.deepEqual(['1', '17', '173', '1730', '17305', '17:30', 'ab1c7'].map(formatTime), ['1', '17', '17:3', '17:30', '17:30', '17:30', '17']);
});
