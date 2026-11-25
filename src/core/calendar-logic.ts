// The Calendar rules: a port of the Home Assistant integration's family_calendar/logic.py, so both give the same answers and
// the app can keep (and later sync) the very same document. `data` is one plain object:
//   events    [event], settings {ha_calendars, show_chores}, reminded {"<event>:<date>": true}
// tests/calendar-golden.test.ts replays a scenario recorded from the Python original and demands identical results.
import { addDays, daysInMonth, diffDays, isValidDay, monday, parts, weekday, type Day } from './dates.ts';
import { newId } from './chores-logic.ts';

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
export const CATEGORIES = ['school', 'sport', 'medical', 'reminder', 'birthday', 'family', 'other'] as const;
export const REPEATS = ['none', 'daily', 'weekly', 'custom', 'yearly'] as const;
const ALL_DAY_REMINDER_TIME = '08:00';

export type Category = (typeof CATEGORIES)[number];
export type Repeat = { type: 'none' } | { type: 'daily' | 'weekly' | 'custom' | 'yearly'; days?: number[]; every?: number; unit?: 'day' | 'week' | 'month'; until?: Day };
export type CalEvent = {
  id: string; title: string; emoji: string; category: Category; people: string[];
  date: Day; end_date: Day | null; all_day: boolean; start_time: string | null; end_time: string | null;
  repeat: Repeat; location: string; notes: string; remind: number | null;
};
export type Occurrence = CalEvent & { event_id: string; occurs: Day };
export type CalendarSettings = { ha_calendars: string[]; show_chores: boolean };
export type CalendarData = { events: CalEvent[]; settings: CalendarSettings; reminded: Record<string, boolean> };
type Raw = Record<string, any>;

export type CalendarErrorCode = 'invalid_format' | 'not_found';
export class CalendarError extends Error {
  code: CalendarErrorCode;
  constructor(message: string, code: CalendarErrorCode = 'invalid_format') { super(message); this.code = code; }
}

// ---- small helpers that behave like Python's ----
const cut = (s: string, n: number): string => Array.from(s).slice(0, n).join('');
const str = (v: unknown): string => (v === undefined || v === null ? 'None' : String(v));
const toInt = (v: unknown): number => {
  const n = typeof v === 'number' ? Math.trunc(v) : parseInt(String(v), 10);
  if (!Number.isFinite(n)) throw new CalendarError('Check the number');
  return n;
};
const get = (raw: Raw, key: string, fallback: unknown): any => (raw[key] !== undefined ? raw[key] : fallback);
const isLeap = (y: number): boolean => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;

export function emptyCalendar(): CalendarData {
  return { events: [], settings: { ha_calendars: [], show_chores: true }, reminded: {} };
}

export function parseDate(value: unknown): Day {
  if (!isValidDay(value)) throw new CalendarError('Not a valid date');
  return value;
}

// ---- events ----

export function cleanRepeat(rep: Raw | null | undefined): Repeat {
  rep = rep || {};
  const kind = rep.type ?? 'none';
  if (!(REPEATS as readonly string[]).includes(kind)) throw new CalendarError('Repeat must be none, daily, weekly, custom or yearly');
  const out: any = { type: kind };
  if (kind === 'none') return out;
  if (kind === 'weekly' || (kind === 'custom' && rep.unit === 'week')) {
    out.days = [...new Set<number>((rep.days ?? []).map(toInt).filter((d: number) => d >= 0 && d <= 6))].sort((a, b) => a - b);
  }
  if (kind === 'custom') {
    const unit = rep.unit ?? 'day';
    if (!['day', 'week', 'month'].includes(unit)) throw new CalendarError('Repeat must be days, weeks or months');
    out.every = Math.max(1, Math.min(toInt(rep.every ?? 1), 365));
    out.unit = unit;
  }
  if (rep.until) out.until = parseDate(rep.until);
  return out;
}

export function cleanEvent(raw: Raw, existing?: CalEvent | null): CalEvent {
  const ev: any = { ...(existing ?? { id: newId() }) };
  const title = str(get(raw, 'title', ev.title ?? '')).trim();
  if (!title || Array.from(title).length > 80) throw new CalendarError('Give the event a title (up to 80 characters)');
  ev.title = title;
  ev.emoji = cut(str(get(raw, 'emoji', ev.emoji ?? '📌')), 8) || '📌';
  const category = get(raw, 'category', ev.category ?? 'other');
  ev.category = (CATEGORIES as readonly string[]).includes(category) ? category : 'other';
  ev.people = [...new Set<string>((get(raw, 'people', ev.people ?? []) as unknown[]).map(p => String(p)))];   // [] = everyone
  ev.date = parseDate(get(raw, 'date', ev.date));
  const endDate = get(raw, 'end_date', ev.end_date);
  ev.end_date = endDate ? parseDate(endDate) : null;
  if (ev.end_date && ev.end_date < ev.date) throw new CalendarError('The end date cannot be before the start');
  ev.all_day = Boolean(get(raw, 'all_day', ev.all_day ?? true));
  for (const field of ['start_time', 'end_time']) {
    const value = get(raw, field, ev[field]);
    if (ev.all_day || value === null || value === undefined || value === '') ev[field] = null;
    else if (TIME_RE.test(String(value))) ev[field] = String(value);
    else throw new CalendarError('Times must look like 15:30');
  }
  if (!ev.all_day && !ev.start_time) throw new CalendarError('Give it a start time, or make it an all day event');
  if (!ev.all_day && ev.end_time && !ev.end_date && ev.end_time < ev.start_time) throw new CalendarError('It cannot end before it starts');
  ev.repeat = cleanRepeat(get(raw, 'repeat', ev.repeat));
  if (ev.repeat.type !== 'none') ev.end_date = null;            // repeating events are single day
  ev.location = cut(str(get(raw, 'location', ev.location ?? '')), 100);
  ev.notes = cut(str(get(raw, 'notes', ev.notes ?? '')), 300);
  const remind = get(raw, 'remind', ev.remind);
  ev.remind = remind === null || remind === undefined || remind === '' ? null : Math.max(0, Math.min(toInt(remind), 7 * 1440));
  return ev as CalEvent;
}

export function occursOn(ev: CalEvent, day: Day): boolean {
  const start = parseDate(ev.date);
  if (day < start) return false;
  const rep: any = ev.repeat ?? { type: 'none' };
  const kind = rep.type ?? 'none';
  if (kind === 'none') return day <= parseDate(ev.end_date || ev.date);
  if (rep.until && day > parseDate(rep.until)) return false;
  if (kind === 'daily') return true;
  if (kind === 'weekly') return (rep.days?.length ? rep.days : [weekday(start)]).includes(weekday(day));
  if (kind === 'yearly') {
    const d = parts(day), s = parts(start);
    if (d.month === s.month && d.day === s.day) return true;
    return s.month === 2 && s.day === 29 && d.month === 2 && d.day === 28 && !isLeap(d.year);
  }
  if (kind === 'custom') {
    const every = Math.max(1, toInt(rep.every ?? 1));
    const unit = rep.unit ?? 'day';
    if (unit === 'day') return diffDays(day, start) % every === 0;
    if (unit === 'week') {
      const weeks = Math.floor(diffDays(monday(day), monday(start)) / 7);
      return weeks % every === 0 && (rep.days?.length ? rep.days : [weekday(start)]).includes(weekday(day));
    }
    if (unit === 'month') {
      const d = parts(day), s = parts(start);
      const months = (d.year - s.year) * 12 + d.month - s.month;
      return months % every === 0 && d.day === Math.min(s.day, daysInMonth(d.year, d.month));
    }
  }
  return false;
}

/** Guests only see events they are on. Everyone else sees everything. */
export function visibleTo(ev: CalEvent, person: { id: string; role: string } | null): boolean {
  if (!person || person.role !== 'guest') return true;
  return (ev.people ?? []).includes(person.id);
}

const cmp = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/** Every occurrence from `start` to `end` inclusive (at most 101 days), in the order they happen. */
export function expand(data: CalendarData, start: Day, end: Day, person: { id: string; role: string } | null = null): Occurrence[] {
  const out: Occurrence[] = [];
  const days = Math.min(diffDays(end, start), 100);
  for (const ev of data.events) {
    if (!visibleTo(ev, person)) continue;
    for (let n = 0; n <= days; n++) {
      const day = addDays(start, n);
      if (occursOn(ev, day)) out.push({ ...ev, event_id: ev.id, occurs: day });
    }
  }
  // Python sorts by (day, all-day first, start time, lower-cased title); equal keys keep their order
  return out
    .map((o, i) => ({ o, i }))
    .sort((a, b) => cmp(a.o.occurs, b.o.occurs) || (a.o.all_day ? 0 : 1) - (b.o.all_day ? 0 : 1) || cmp(a.o.start_time ?? '', b.o.start_time ?? '') || cmp(a.o.title.toLowerCase(), b.o.title.toLowerCase()) || a.i - b.i)
    .map(x => x.o);
}

// ---- changes the app makes (the integration does the same inside its websocket handlers) ----

export function addEvent(data: CalendarData, raw: Raw): CalEvent {
  const event = cleanEvent(raw);
  data.events.push(event);
  return event;
}

export function updateEvent(data: CalendarData, eventId: string, raw: Raw): CalEvent {
  const old = data.events.find(e => e.id === eventId);
  if (!old) throw new CalendarError('That event no longer exists', 'not_found');
  Object.assign(old, cleanEvent(raw, old));
  return old;
}

export function deleteEvent(data: CalendarData, eventId: string): void {
  data.events = data.events.filter(e => e.id !== eventId);
}

// ---- settings, reminders, housekeeping ----

export function cleanSettings(raw: Raw, existing: CalendarSettings): CalendarSettings {
  const out: any = { ...existing };
  if (raw.ha_calendars !== undefined) out.ha_calendars = [...new Set<string>(raw.ha_calendars.map((e: unknown) => String(e)).filter((e: string) => e.startsWith('calendar.')))].slice(0, 20);
  if (raw.show_chores !== undefined) out.show_chores = Boolean(raw.show_chores);
  return out;
}

/** When (phone clock, ms) the reminder for this event on this day should go off; null if it has no reminder. */
export function reminderTime(ev: Pick<CalEvent, 'remind' | 'all_day' | 'start_time'>, day: Day): number | null {
  if (ev.remind === null || ev.remind === undefined) return null;
  const [hh, mm] = (ev.start_time || ALL_DAY_REMINDER_TIME).split(':').map(Number);
  const d = parts(day);
  const at = new Date(d.year, d.month - 1, d.day, hh, mm).getTime();
  return ev.all_day ? (ev.remind >= 1440 ? at - ev.remind * 60_000 : at) : at - ev.remind * 60_000;
}

/**
 * (event, day) pairs whose reminder time has just passed, each returned once. Times are on the phone's own clock.
 * `now` is a real moment; the event times are read as local times.
 */
export function dueReminders(data: CalendarData, now: Date, windowMinutes = 15): { event: CalEvent; day: Day }[] {
  const out: { event: CalEvent; day: Day }[] = [];
  const p = (n: number) => String(n).padStart(2, '0');
  const today = `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
  for (const ev of data.events) {
    if (ev.remind === null || ev.remind === undefined) continue;
    for (let ahead = 0; ahead <= 8; ahead++) {                 // a reminder can be set up to a week before
      const day = addDays(today, ahead);
      if (!occursOn(ev, day)) continue;
      if (data.reminded[`${ev.id}:${day}`]) continue;
      const fire = reminderTime(ev, day)!;
      if (fire <= now.getTime() && now.getTime() < fire + windowMinutes * 60_000) out.push({ event: ev, day });
    }
  }
  return out;
}

export function markReminded(data: CalendarData, ev: Pick<CalEvent, 'id'>, day: Day): void {
  data.reminded[`${ev.id}:${day}`] = true;
}

export function prune(data: CalendarData, today: Day, keepDays = 14): void {
  const cutoff = addDays(today, -keepDays);
  for (const key of Object.keys(data.reminded)) if (key.split(':').slice(1).join(':') < cutoff) delete data.reminded[key];
}
