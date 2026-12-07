import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addTime, clock, devicesFrom, finished, hms, methodParts, newTimer, pause, remaining, resume, running, satelliteTimers, sorted } from '../src/core/timers.ts';

const T0 = 1_800_000_000_000;

test('a timer counts down from when it was started, also while the app is closed', () => {
  const t = newTimer('a', 'Pasta', 600, T0);
  assert.equal(remaining(t, T0), 600);
  assert.equal(remaining(t, T0 + 61_000), 539);
  assert.equal(finished(t, T0 + 599_000), false);
  assert.equal(finished(t, T0 + 600_000), true);
  assert.equal(remaining(t, T0 + 900_000), 0);
});

test('pausing keeps what is left, resuming carries on from there', () => {
  let t = newTimer('a', '', 300, T0);
  t = pause(t, T0 + 100_000);
  assert.equal(t.endsAt, null);
  assert.equal(remaining(t, T0 + 500_000), 200);
  t = resume(t, T0 + 500_000);
  assert.equal(remaining(t, T0 + 550_000), 150);
  assert.equal(t.label, '5 min timer');
});

test('adding a minute, also to one that has gone off', () => {
  let t = newTimer('a', 'Eggs', 60, T0);
  t = addTime(t, 60, T0 + 30_000);
  assert.equal(remaining(t, T0 + 30_000), 90);
  assert.equal(t.total, 120);
  t = addTime(t, 60, T0 + 500_000);             // went off long ago: starts again with one minute
  assert.equal(remaining(t, T0 + 500_000), 60);
  assert.equal(addTime(newTimer('b', '', 30, T0), -120, T0).left, 1);  // never below a second
});

test('going off first, then the soonest, then paused', () => {
  const a = newTimer('a', 'a', 600, T0);
  const b = newTimer('b', 'b', 60, T0);
  const c = pause(newTimer('c', 'c', 10, T0), T0);
  const d = newTimer('d', 'd', 5, T0 - 10_000);
  assert.deepEqual(sorted([a, b, c, d], T0).map(t => t.id), ['d', 'b', 'a', 'c']);
});

test('clock and words', () => {
  assert.equal(clock(75), '1:15');
  assert.equal(clock(3725), '1:02:05');
  assert.equal(clock(600, true), '10 min');
  assert.equal(clock(3900, true), '1 hr 5 min');
  assert.equal(clock(45, true), '45 s');
});

const times = (s: string) => methodParts(s).filter(p => p.seconds).map(p => [p.text, p.seconds]);

test('times in a method become timers', () => {
  assert.deepEqual(times('Simmer for 10 minutes, then rest 5 mins.'), [['10 minutes', 600], ['5 mins', 300]]);
  assert.deepEqual(times('Bake 1 hour 30 minutes'), [['1 hour 30 minutes', 5400]]);
  assert.deepEqual(times('Roast 1 hr and 5 mins'), [['1 hr and 5 mins', 3900]]);
  assert.deepEqual(times('Cook 10-12 minutes until golden'), [['10-12 minutes', 720]]);
  assert.deepEqual(times('Cook 10 to 12 minutes'), [['10 to 12 minutes', 720]]);
  assert.deepEqual(times('Leave 1 1/2 hours'), [['1 1/2 hours', 5400]]);
  assert.deepEqual(times('Leave 1.5 hours'), [['1.5 hours', 5400]]);
  assert.deepEqual(times('Microwave 45 seconds'), [['45 seconds', 45]]);
  assert.deepEqual(times('Bake 20m'), [['20m', 1200]]);
  assert.deepEqual(times('Add 2 scoops and 5 m of string'), []);
  assert.deepEqual(times('Heat to 180 degrees'), []);
  assert.equal(methodParts('Simmer for 10 minutes.').map(p => p.text).join(''), 'Simmer for 10 minutes.');
  assert.deepEqual(methodParts('Stir.'), [{ text: 'Stir.' }]);
});

const STATES = [
  { entity_id: 'timer_list.kitchen_tablet_timers', state: '1', attributes: { friendly_name: 'Kitchen Tablet Timers' } },
  { entity_id: 'timer_list.study_panel_timers', state: '0', attributes: {} },
  { entity_id: 'light.x', state: 'on', attributes: {} },
];

test('the timer lists Home Assistant has are found and named by their device', () => {
  assert.deepEqual(devicesFrom(STATES), [{ entity: 'timer_list.kitchen_tablet_timers', name: 'Kitchen Tablet' }, { entity: 'timer_list.study_panel_timers', name: 'study panel' }]);
  assert.deepEqual(devicesFrom(undefined), []);
  assert.deepEqual(devicesFrom([{ entity_id: 'light.a' }]), []);
});

test('the answer of get_timers becomes timers, keeping only the running and paused ones', () => {
  const devices = devicesFrom(STATES);
  const list = satelliteTimers({
    'timer_list.kitchen_tablet_timers': { timers: [
      { timer_id: 'A', name: null, status: 'active', total_duration: 420, finishes_at: '2026-12-07T04:22:36.239Z', remaining: 393.2 },
      { timer_id: 'B', name: 'Pasta', status: 'paused', total_duration: 600, paused_remaining: 250, remaining: 250 },
      { timer_id: 'C', name: 'Old', status: 'finished', total_duration: 60, remaining: 0 },
      { timer_id: 'D', status: 'cancelled', total_duration: 60 },
    ] },
    'timer_list.study_panel_timers': { timers: [] },
  }, devices);
  assert.deepEqual(list.map(t => t.id), ['sat-A', 'sat-B']);
  assert.equal(list[0].label, '7 min timer');
  assert.equal(list[0].total, 420);
  assert.equal(list[0].endsAt, Date.parse('2026-12-07T04:22:36.239Z'));
  assert.deepEqual(list[0].remote, { entity: 'timer_list.kitchen_tablet_timers', id: 'A', device: 'Kitchen Tablet' });
  assert.equal(list[1].label, 'Pasta');
  assert.equal(list[1].endsAt, null);
  assert.equal(list[1].left, 250);
  assert.equal(running(list[1]), false);
  assert.deepEqual(satelliteTimers(null, devices), []);
});

test('a duration is written the way Home Assistant wants it', () => {
  assert.equal(hms(90), '00:01:30');
  assert.equal(hms(3725), '01:02:05');
  assert.equal(hms(0), '00:00:01');
});
