// The other Home Assistant calendars an adult picked to show next to the family's own (holidays, work, bins…).
// As in the hub (modules/calendar/data.js). The app keeps a copy, so they also show without a connection. Pure code.
import { addDays, diffDays, localToday, type Day } from './dates.ts';

export type HaCalendar = { entity: string; name: string };
/** One day of one event: an event that runs over several days has one of these for each. */
export type HaEvent = { calendar: string; name: string; date: Day; title: string; all_day: boolean; start_time: string | null; end_time: string | null; location: string; notes: string };
export type HaEventCache = { picks: string[]; events: HaEvent[] };

export const HA_COLOUR = '#7fa6c0';
export const HA_EVENTS_KEY = 'ha_events';
export const HA_CALENDARS_KEY = 'ha_calendar_list';
export const HA_EVENTS_MAX_AGE = 15 * 60 * 1000;
/** How far back and ahead events are fetched. */
export const HA_DAYS_BACK = 62;
export const HA_DAYS_AHEAD = 400;
const MAX_SPAN = 60;

const cut = (v: unknown, n: number): string => String(v ?? '').slice(0, n);
const clock = (d: Date): string => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

/** The calendars Home Assistant has, by name. */
export function calendarsFrom(states: unknown): HaCalendar[] {
  if (!Array.isArray(states)) return [];
  return states.filter((s: any) => typeof s?.entity_id === 'string' && s.entity_id.startsWith('calendar.'))
    .map((s: any) => ({ entity: s.entity_id as string, name: cut(s.attributes?.friendly_name || s.entity_id, 80) }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** The answer of calendar.get_events, one entry per calendar and day, kept between `from` and `to`. */
export function haEventsFrom(response: unknown, names: HaCalendar[], from: Day, to: Day): HaEvent[] {
  const out: HaEvent[] = [];
  for (const [entity, body] of Object.entries((response ?? {}) as Record<string, any>)) {
    const name = names.find(c => c.entity === entity)?.name ?? entity;
    for (const ev of Array.isArray(body?.events) ? body.events : []) {
      const start = String(ev?.start ?? '');
      const allDay = /^\d{4}-\d{2}-\d{2}$/.test(start);
      const s = allDay ? null : new Date(start);
      const e = allDay ? null : new Date(String(ev.end ?? start));
      if (s && Number.isNaN(s.getTime())) continue;
      const first: Day = allDay ? start : localToday(s!);
      // an all day event ends the day before its end date
      let last: Day = allDay ? addDays(String(ev.end ?? addDays(start, 1)), -1) : localToday(e && !Number.isNaN(e.getTime()) ? e : s!);
      if (last < first) last = first;
      const long = diffDays(last, first);
      for (let n = 0; n <= Math.min(long, MAX_SPAN); n++) {
        const date = addDays(first, n);
        if (date < from || date > to) continue;
        const whole = allDay || long > 0;
        out.push({
          calendar: entity, name, date, title: cut(ev.summary || '(no title)', 120), all_day: whole,
          start_time: whole ? null : clock(s!), end_time: whole || !e || Number.isNaN(e.getTime()) ? null : clock(e),
          location: cut(ev.location, 120), notes: cut(ev.description, 500),
        });
      }
    }
  }
  const order = (x: HaEvent) => `${x.date}|${x.all_day ? '0' : '1'}|${x.start_time ?? ''}|${x.title.toLowerCase()}`;
  return out.sort((a, b) => order(a).localeCompare(order(b)));
}

const parse = <T,>(raw: string | null | undefined, fallback: T, ok: (v: any) => boolean): T => {
  try { const v = JSON.parse(raw ?? ''); return ok(v) ? v as T : fallback; } catch { return fallback; }
};
export const parseEventCache = (raw: string | null | undefined): HaEventCache => parse(raw, { picks: [], events: [] }, v => Array.isArray(v?.events) && Array.isArray(v?.picks));
export const parseCalendars = (raw: string | null | undefined): HaCalendar[] => parse(raw, [] as HaCalendar[], Array.isArray);
