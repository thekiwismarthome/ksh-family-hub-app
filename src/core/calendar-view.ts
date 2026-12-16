// What the Calendar screens show, worked out from the documents. No phone code, so it is tested in Node.
import { addDays, daysInMonth, diffDays, firstOfMonth, monday, parts, weekday, type Day } from './dates.ts';
import { dayItems, type Chore, type ChoresData, type Item } from './chores-logic.ts';
import { choreIsFor } from './chores-view.ts';
import { expand, type CalendarData, type Category, type Occurrence } from './calendar-logic.ts';
import { HA_COLOUR, type HaEvent } from './ha-calendar.ts';

export type Who = { id: string; role: string } | null;

export type Entry =
  | { kind: 'event'; occ: Occurrence }
  | { kind: 'ha'; ha: HaEvent }
  | { kind: 'chore'; chore: Chore; item: Item };

export const CATEGORY_COLOURS: Record<Category, string> = {
  school: '#4a86f0', sport: '#f0903f', medical: '#e46d5e', reminder: '#6f80f2', birthday: '#cf6fb6', family: '#4fd1a1', other: '#8f7cf0',
};
export const CATEGORY_LABELS: Record<Category, string> = {
  school: 'School', sport: 'Sport', medical: 'Appointment', reminder: 'Reminder', birthday: 'Birthday', family: 'Family', other: 'Other',
};
/** The picture each type of event starts with. */
export const CATEGORY_EMOJI: Record<Category, string> = { school: '🎒', sport: '⚽', medical: '🦷', reminder: '🔔', birthday: '🎂', family: '👨‍👩‍👧', other: '📌' };
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const WEEKDAYS_LONG = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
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

/** Events of the other calendars that are still picked. A guest sees only the events they are on, so none of these. */
const shownHa = (cal: CalendarData, ha: HaEvent[], who: Who): HaEvent[] => (who?.role === 'guest' ? [] : ha.filter(h => cal.settings.ha_calendars.includes(h.calendar)));

/** All day first, then by start time. */
const startKey = (e: Entry): string => {
  const x = e.kind === 'event' ? e.occ : e.kind === 'ha' ? e.ha : null;
  return !x || x.all_day ? '' : x.start_time ?? '';
};

/** Everything on one day: events in time order, then the chores due. Chores only when the calendar is set to show them. */
export function dayEntries(cal: CalendarData, chores: ChoresData, day: Day, who: Who, ha: HaEvent[] = []): Entry[] {
  const out: Entry[] = expand(cal, day, day, who).map(occ => ({ kind: 'event', occ }));
  const others: Entry[] = shownHa(cal, ha, who).filter(h => h.date === day).map(h => ({ kind: 'ha', ha: h }));
  if (others.length) { out.push(...others); out.sort((a, b) => startKey(a).localeCompare(startKey(b))); }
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
export function monthMarks(cal: CalendarData, chores: ChoresData, weeks: Day[][], who: Who, ha: HaEvent[] = []): Record<Day, Mark> {
  const start = weeks[0][0], end = weeks[weeks.length - 1][6];
  const marks: Record<Day, Mark> = {};
  const mark = (d: Day): Mark => (marks[d] ??= { events: 0, chores: 0, colours: [] });
  for (const occ of expand(cal, start, end, who)) {
    const m = mark(occ.occurs);
    m.events++;
    const colour = CATEGORY_COLOURS[occ.category];
    if (m.colours.length < 3 && !m.colours.includes(colour)) m.colours.push(colour);
  }
  for (const h of shownHa(cal, ha, who)) {
    if (h.date < start || h.date > end) continue;
    const m = mark(h.date);
    m.events++;
    if (m.colours.length < 3 && !m.colours.includes(HA_COLOUR)) m.colours.push(HA_COLOUR);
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
export function agenda(cal: CalendarData, from: Day, days: number, who: Who, ha: HaEvent[] = []): AgendaDay[] {
  const out: AgendaDay[] = [];
  const by = new Map<Day, Entry[]>();
  for (const occ of expand(cal, from, addDays(from, Math.min(days, 100) - 1), who)) {
    const list = by.get(occ.occurs) ?? [];
    list.push({ kind: 'event', occ });
    by.set(occ.occurs, list);
  }
  const to = addDays(from, Math.min(days, 100) - 1);
  for (const h of shownHa(cal, ha, who)) {
    if (h.date < from || h.date > to) continue;
    const list = by.get(h.date) ?? [];
    list.push({ kind: 'ha', ha: h });
    by.set(h.date, list);
  }
  for (const [day, entries] of [...by.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1))) out.push({ day, entries: entries.sort((a, b) => startKey(a).localeCompare(startKey(b))) });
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
  { minutes: null, label: 'No reminder' }, { minutes: 0, label: 'At the time' }, { minutes: 10, label: '10 minutes before' }, { minutes: 30, label: '30 minutes before' },
  { minutes: 60, label: '1 hour before' }, { minutes: 1440, label: '1 day before' },
];

/** Only what concerns one person: events for them or for everyone, and chores they can do. null keeps everything. */
export function forPerson(entries: Entry[], personId: string | null): Entry[] {
  if (!personId) return entries;
  return entries.filter(e => (e.kind === 'chore' ? choreIsFor(e.chore, personId) : e.kind === 'ha' || !e.occ.people.length || e.occ.people.includes(personId)));
}

/** "30 Nov – 6 Dec 2026" for the week a day is in. */
export function weekTitle(day: Day): string {
  const from = monday(day), to = addDays(from, 6);
  const a = parts(from), b = parts(to);
  const short = (m: number) => MONTHS[m - 1].slice(0, 3);
  const left = a.month === b.month ? `${a.day}` : `${a.day} ${short(a.month)}${a.year === b.year ? '' : ` ${a.year}`}`;
  return `${left} – ${b.day} ${short(b.month)} ${b.year}`;
}
