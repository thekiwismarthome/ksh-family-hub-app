// What the Calendar screens show, worked out from the documents. No phone code, so it is tested in Node.
import { addDays, daysInMonth, diffDays, firstOfMonth, monday, parts, weekday, type Day } from './dates.ts';
import { dayItems, type Chore, type ChoresData, type Item } from './chores-logic.ts';
import { choreIsFor } from './chores-view.ts';
import { expand, type CalendarData, type Category, type Occurrence } from './calendar-logic.ts';

export type Who = { id: string; role: string } | null;

export type Entry =
  | { kind: 'event'; occ: Occurrence }
  | { kind: 'chore'; chore: Chore; item: Item };

export const CATEGORY_COLOURS: Record<Category, string> = {
  school: '#4C8DFF', sport: '#2FBF71', medical: '#F0555B', reminder: '#F5A524', birthday: '#F06BA8', family: '#9B6BFF', other: '#8A8F98',
};
export const CATEGORY_LABELS: Record<Category, string> = {
  school: 'School', sport: 'Sport', medical: 'Medical', reminder: 'Reminder', birthday: 'Birthday', family: 'Family', other: 'Other',
};
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export const monthTitle = (day: Day): string => { const p = parts(day); return `${MONTHS[p.month - 1]} ${p.year}`; };

/** The first of the month a number of months away from `day`. */
export function addMonths(day: Day, n: number): Day {
  const p = parts(day);
  const idx = p.year * 12 + (p.month - 1) + n;
  const y = Math.floor(idx / 12), m = (idx % 12) + 1;
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-01`;
}

/** Move a date by days, months or years; a day that does not exist in the new month becomes that month's last day. */
export function shiftDay(day: Day, unit: 'day' | 'month' | 'year', n: number): Day {
  if (unit === 'day') return addDays(day, n);
  const p = parts(day);
  const first = addMonths(day, unit === 'year' ? n * 12 : n);
  const q = parts(first);
  return `${first.slice(0, 8)}${String(Math.min(p.day, daysInMonth(q.year, q.month))).padStart(2, '0')}`;
}

/** The weeks shown for a month, Monday first: five or six rows of seven days. */
export function monthGrid(day: Day): Day[][] {
  const first = firstOfMonth(day);
  const p = parts(first);
  const start = monday(first);
  const rows = Math.ceil((weekday(first) + daysInMonth(p.year, p.month)) / 7);
  return Array.from({ length: rows }, (_, r) => Array.from({ length: 7 }, (_, c) => addDays(start, r * 7 + c)));
}

const choreFilter = (who: Who): string | null => (who && who.role !== 'adult' ? who.id : null);

/** Everything on one day: events in time order, then the chores due. Chores only when the calendar is set to show them. */
export function dayEntries(cal: CalendarData, chores: ChoresData, day: Day, who: Who): Entry[] {
  const out: Entry[] = expand(cal, day, day, who).map(occ => ({ kind: 'event', occ }));
  if (cal.settings.show_chores) {
    const filter = choreFilter(who);
    const rows = dayItems(chores, day)
      .map(item => ({ item, chore: chores.chores.find(c => c.id === item.chore_id)! }))
      .filter(r => r.chore && choreIsFor(r.chore, filter))
      .sort((a, b) => (a.chore.due_time ?? '99:99').localeCompare(b.chore.due_time ?? '99:99') || a.chore.name.localeCompare(b.chore.name));
    for (const r of rows) out.push({ kind: 'chore', chore: r.chore, item: r.item });
  }
  return out;
}

export type Mark = { events: number; chores: number; colours: string[] };

/** For each day of a month grid: how many events and chores, and the colours of the first few events (for the dots). */
export function monthMarks(cal: CalendarData, chores: ChoresData, weeks: Day[][], who: Who): Record<Day, Mark> {
  const start = weeks[0][0], end = weeks[weeks.length - 1][6];
  const marks: Record<Day, Mark> = {};
  const mark = (d: Day): Mark => (marks[d] ??= { events: 0, chores: 0, colours: [] });
  for (const occ of expand(cal, start, end, who)) {
    const m = mark(occ.occurs);
    m.events++;
    const colour = CATEGORY_COLOURS[occ.category];
    if (m.colours.length < 3 && !m.colours.includes(colour)) m.colours.push(colour);
  }
  if (cal.settings.show_chores) {
    const filter = choreFilter(who);
    for (let n = 0; n <= diffDays(end, start); n++) {
      const d = addDays(start, n);
      const count = dayItems(chores, d).filter(i => { const c = chores.chores.find(x => x.id === i.chore_id); return c && choreIsFor(c, filter); }).length;
      if (count) mark(d).chores = count;
    }
  }
  return marks;
}

export type AgendaDay = { day: Day; entries: Entry[] };

/** The next `days` days that have something on them (events only: chores have their own screen). */
export function agenda(cal: CalendarData, from: Day, days: number, who: Who): AgendaDay[] {
  const out: AgendaDay[] = [];
  const by = new Map<Day, Entry[]>();
  for (const occ of expand(cal, from, addDays(from, Math.min(days, 100) - 1), who)) {
    const list = by.get(occ.occurs) ?? [];
    list.push({ kind: 'event', occ });
    by.set(occ.occurs, list);
  }
  for (const [day, entries] of [...by.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1))) out.push({ day, entries });
  return out;
}

/** "All day", "14:30" or "14:30–15:30". */
export function timeText(occ: Pick<Occurrence, 'all_day' | 'start_time' | 'end_time'>): string {
  if (occ.all_day) return 'All day';
  return occ.end_time ? `${occ.start_time}–${occ.end_time}` : occ.start_time ?? '';
}

/** "Day 2 of 4" for an event that runs over several days, otherwise ''. */
export function spanText(occ: Pick<Occurrence, 'date' | 'end_date' | 'occurs'>): string {
  if (!occ.end_date || occ.end_date === occ.date) return '';
  return `Day ${diffDays(occ.occurs, occ.date) + 1} of ${diffDays(occ.end_date, occ.date) + 1}`;
}

/** How early the reminder is, as words. */
export function remindText(minutes: number | null): string {
  if (minutes === null) return 'No reminder';
  if (minutes === 0) return 'At the time';
  if (minutes < 60) return `${minutes} min before`;
  if (minutes < 1440) return `${minutes / 60} hour${minutes === 60 ? '' : 's'} before`;
  const d = minutes / 1440;
  return `${d} day${d === 1 ? '' : 's'} before`;
}

export const REMIND_CHOICES: { minutes: number | null; label: string }[] = [
  { minutes: null, label: 'None' }, { minutes: 0, label: 'At the time' }, { minutes: 15, label: '15 min' }, { minutes: 60, label: '1 hour' },
  { minutes: 1440, label: '1 day' }, { minutes: 2880, label: '2 days' },
];
