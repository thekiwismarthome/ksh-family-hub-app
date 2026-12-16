// What the Chores screens show, worked out from the document. No phone code, so it is tested in Node.
import type { Day } from './dates.ts';
import { addDays } from './dates.ts';
import {
  canDo, dayItems, dayRuns, freePoints, overdueItems, balances, pending, stepsForDay,
  type Actor, type Chore, type ChoresData, type Item, type Routine, type Step,
} from './chores-logic.ts';
import type { Person } from './people.ts';

export type Row = { chore: Chore; item: Item; canDo: boolean };

/** A chore belongs to a person's view when it is theirs, or when it is for anyone. */
export const choreIsFor = (chore: Chore, personId: string | null): boolean =>
  !personId || !chore.assignees.length || chore.assignees.includes(personId);

export function choreRows(data: ChoresData, day: Day, filter: string | null, actor: Actor | null): Row[] {
  return dayItems(data, day)
    .map(item => ({ chore: data.chores.find(c => c.id === item.chore_id)!, item }))
    .filter(r => choreIsFor(r.chore, filter))
    .map(r => ({ ...r, canDo: !!actor && canDo(r.chore, actor) }));
}

export type DayView = { todo: Row[]; waiting: Row[]; done: Row[]; overdue: Row[] };

const byDueTime = (a: Row, b: Row) => (a.chore.due_time ?? '99:99').localeCompare(b.chore.due_time ?? '99:99') || a.chore.name.localeCompare(b.chore.name);

export function dayView(data: ChoresData, day: Day, today: Day, filter: string | null, actor: Actor | null): DayView {
  const rows = choreRows(data, day, filter, actor);
  const overdue = day === today
    ? overdueItems(data, today).map(item => ({ chore: data.chores.find(c => c.id === item.chore_id)!, item }))
        .filter(r => choreIsFor(r.chore, filter)).map(r => ({ ...r, canDo: !!actor && canDo(r.chore, actor) }))
    : [];
  return {
    todo: rows.filter(r => r.item.status === 'open' || r.item.status === 'rejected').sort(byDueTime),
    waiting: rows.filter(r => r.item.status === 'done').sort(byDueTime),
    done: rows.filter(r => r.item.status === 'approved').sort(byDueTime),
    overdue: overdue.sort((a, b) => b.item.date.localeCompare(a.item.date) || byDueTime(a, b)),
  };
}

export type RoutineCard = { routine: Routine; person: Person; steps: Step[]; doneIds: string[]; completed: boolean; doneCount: number };

/** One card for each person a routine is for (a routine for "anyone" gets a card for each child and adult). A routine with no steps on `day` is left out unless `all`. */
export function routineCards(data: ChoresData, people: Person[], day: Day, filter: string | null, all = false): RoutineCard[] {
  const runs = dayRuns(data, day);
  const out: RoutineCard[] = [];
  for (const routine of data.routines) {
    if (routine.active === false) continue;
    const steps = stepsForDay(routine, day);
    if (!steps.length && !all) continue;
    const who = routine.assignees.length ? people.filter(p => routine.assignees.includes(p.id)) : people.filter(p => p.role !== 'guest');
    for (const person of who) {
      if (filter && person.id !== filter) continue;
      const run = runs[`${routine.id}:${person.id}`];
      const doneIds = run?.steps.filter(id => steps.some(s => s.id === id)) ?? [];
      out.push({ routine, person, steps, doneIds, completed: !!run?.completed, doneCount: doneIds.length });
    }
  }
  return out;
}

export type Standing = { person: Person; points: number; free: number };
/** Everyone who can earn points, richest first. */
export function standings(data: ChoresData, people: Person[]): Standing[] {
  const bal = balances(data);
  return people.filter(p => p.role !== 'guest')
    .map(person => ({ person, points: bal[person.id] ?? 0, free: freePoints(data, person.id) }))
    .sort((a, b) => b.points - a.points || a.person.name.localeCompare(b.person.name));
}

/** Everything waiting for an adult: chores done, and rewards asked for. */
export function waitingForAdult(data: ChoresData) {
  return {
    chores: pending(data).map(p => ({ ...p, chore: data.chores.find(c => c.id === p.chore_id) })).filter(p => p.chore),
    rewards: data.redemptions.filter(r => r.status === 'requested'),
  };
}

export const weekDays = (day: Day): Day[] => Array.from({ length: 7 }, (_, i) => addDays(day, i));
export const dayLabel = (day: Day, today: Day): string => {
  if (day === today) return 'Today';
  if (day === addDays(today, 1)) return 'Tomorrow';
  if (day === addDays(today, -1)) return 'Yesterday';
  const d = new Date(`${day}T12:00:00`);
  return d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short' });
};

/** A time typed as digits, shown as 17:30. */
export const formatTime = (s: string): string => { const d = s.replace(/\D/g, '').slice(0, 4); return d.length > 2 ? `${d.slice(0, 2)}:${d.slice(2)}` : d; };

const SHORT_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
/** How often a chore comes round, in words. */
export function repeatText(rec: Chore['recurrence']): string {
  const on = (days: number[]) => (days.length === 2 && days.includes(5) && days.includes(6) ? 'the weekend' : [...days].sort().map(d => SHORT_DAYS[d]).join(', '));
  if (rec.type === 'daily') return 'Every day';
  if (rec.type === 'once') return `Once, on ${rec.date}`;
  if (rec.type === 'weekly') return `${rec.any ? 'Once each week, any of ' : 'Weekly on '}${on(rec.days)}`;
  const unit = rec.every === 1 ? rec.unit : `${rec.every} ${rec.unit}s`;
  return `Every ${unit}${rec.days?.length ? ` on ${on(rec.days)}` : ''}${rec.any ? ' (any of those days)' : ''}`;
}

/** How often a chore comes round, in the words the hub's chore list uses ("Daily", "Weekly: Mon, Wed", "Once each weekend"). */
export function recurrenceText(recurrence: Chore['recurrence']): string {
  const rec = recurrence as { type: string; days?: number[]; any?: boolean; every?: number; unit?: string; date?: string };
  const days = (rec.days ?? []).map(d => SHORT_DAYS[d]).join(', ');
  const every = rec.every ?? 1;
  if (rec.any) {
    const weekend = (rec.days ?? []).length === 2 && !!rec.days?.includes(5) && !!rec.days?.includes(6);
    if (rec.type === 'custom' && every > 1) return weekend ? `One weekend in every ${every}` : `Once every ${every} weeks: ${days}`;
    return weekend ? 'Once each weekend' : `Once a week, any of: ${days}`;
  }
  if (rec.type === 'weekly') return days ? `Weekly: ${days}` : 'Weekly';
  if (rec.type === 'once') return `Once, ${rec.date}`;
  if (rec.type === 'custom') {
    const unit = rec.unit || 'day';
    return `Every ${every > 1 ? `${every} ${unit}s` : unit}${unit === 'week' && days ? `: ${days}` : ''}`;
  }
  return 'Daily';
}
