// What the home-screen widget shows: today at a glance. Pure, so it is tested in Node.
import { parts, weekday, type Day } from './dates.ts';
import { dayEntries, MONTHS, WEEKDAYS } from './calendar-view.ts';
import { timeText } from './calendar-view.ts';
import type { CalendarData } from './calendar-logic.ts';
import type { ChoresData } from './chores-logic.ts';
import type { HaEvent } from './ha-calendar.ts';

export type WidgetRow = { time: string; emoji: string; title: string; done: boolean; kind: 'event' | 'chore' };
export type WidgetData = { heading: string; summary: string; rows: WidgetRow[]; more: number };

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function todaySummary(cal: CalendarData, chores: ChoresData, today: Day, max = 5, ha: HaEvent[] = []): WidgetData {
  const p = parts(today);
  const heading = `${WEEKDAYS[weekday(today)]} ${p.day} ${MONTHS[p.month - 1].slice(0, 3)}`;
  const all: WidgetRow[] = dayEntries({ ...cal, settings: { ...cal.settings, show_chores: true } }, chores, today, null, ha).map(e => e.kind === 'ha'
    ? { time: e.ha.start_time ?? '', emoji: '🗓️', title: e.ha.title, done: false, kind: 'event' as const }
    : e.kind === 'event'
    ? { time: e.occ.all_day ? '' : timeText({ all_day: false, start_time: e.occ.start_time, end_time: null }), emoji: e.occ.emoji, title: e.occ.title, done: false, kind: 'event' as const }
    : { time: e.chore.due_time ?? '', emoji: e.chore.emoji, title: e.chore.name, done: e.item.status === 'done' || e.item.status === 'approved', kind: 'chore' as const });
  // what is still to do comes first, in time order; what is finished goes to the end
  const order = (r: WidgetRow) => `${r.done ? '1' : '0'}${r.time || '00:00'}`;
  const rows = all.map((r, i) => ({ r, i })).sort((a, b) => order(a.r).localeCompare(order(b.r)) || a.i - b.i).map(x => x.r);
  const events = rows.filter(r => r.kind === 'event').length;
  const todo = rows.filter(r => r.kind === 'chore' && !r.done).length;
  const counts = [events ? plural(events, 'event') : '', todo ? `${plural(todo, 'chore')} to do` : (rows.some(r => r.kind === 'chore') ? 'chores all done' : '')].filter(Boolean).join(' · ');
  const summary = !rows.length ? 'Nothing planned' : counts.charAt(0).toUpperCase() + counts.slice(1);
  return { heading, summary, rows: rows.slice(0, max), more: Math.max(0, rows.length - max) };
}
