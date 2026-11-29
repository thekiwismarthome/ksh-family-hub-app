// Which reminders the phone should have waiting, and which of them it already has. Pure, no phone code, so it is tested in Node.
//
// The phone schedules its own notifications ahead of time (so they arrive even when the app is closed). The plan is rebuilt
// whenever the calendar or the chores change, and compared with what is already scheduled so that nothing is sent twice.
import { addDays, localToday, parts, weekday, type Day } from './dates.ts';
import { occursOn as eventOccursOn, reminderTime, type CalendarData } from './calendar-logic.ts';
import { jobKey, occursOn as choreOccursOn, type ChoresData } from './chores-logic.ts';
import { MONTHS, WEEKDAYS } from './calendar-view.ts';

/** `people` are the family members this phone should remind about; empty means everyone. */
export type ReminderPrefs = { on: boolean; people: string[] };
export const DEFAULT_REMINDERS: ReminderPrefs = { on: true, people: [] };

export type Planned = {
  /** Also the notification's identifier. It changes whenever the time or the words change, so an edit replaces the old one. */
  id: string;
  /** When it should go off: a real moment, in milliseconds. */
  at: number;
  title: string;
  body: string;
  /** Which screen a tap opens. */
  screen: 'calendar' | 'chores';
};

/** At most this many are scheduled at once (Android keeps every one of them, so this stays well within reason). */
export const MAX_PLANNED = 60;
/** How far ahead to look, in days. */
export const HORIZON_DAYS = 14;

function shortHash(text: string): string {
  let h = 5381;
  for (const ch of text) h = ((h * 33) ^ ch.codePointAt(0)!) >>> 0;
  return h.toString(36);
}

/** "Today", "Tomorrow" or "Fri 4 Dec", counted from the day the reminder goes off. */
export function dayWords(day: Day, from: Day): string {
  if (day === from) return 'Today';
  if (day === addDays(from, 1)) return 'Tomorrow';
  const p = parts(day);
  return `${WEEKDAYS[weekday(day)]} ${p.day} ${MONTHS[p.month - 1].slice(0, 3)}`;
}

const wanted = (prefs: ReminderPrefs, who: string[]): boolean => !who.length || !prefs.people.length || who.some(id => prefs.people.includes(id));

export function planReminders(cal: CalendarData, chores: ChoresData, prefs: ReminderPrefs, now: Date,
  horizonDays = HORIZON_DAYS, max = MAX_PLANNED): Planned[] {
  if (!prefs.on) return [];
  const out: Planned[] = [];
  const today = localToday(now);
  const make = (kind: string, itemId: string, day: Day, at: number, title: string, body: string, screen: Planned['screen']) => {
    out.push({ id: `${kind}|${itemId}|${day}|${at}|${shortHash(`${title}\n${body}`)}`, at, title, body, screen });
  };

  for (const ev of cal.events) {
    if (ev.remind === null || ev.remind === undefined || !wanted(prefs, ev.people ?? [])) continue;
    // a reminder can be set a week ahead, so the event may be that much further away than the reminder
    for (let ahead = 0; ahead <= horizonDays + 8; ahead++) {
      const day = addDays(today, ahead);
      if (!eventOccursOn(ev, day) || cal.reminded[`${ev.id}:${day}`]) continue;
      const at = reminderTime(ev, day)!;
      if (at <= now.getTime() || at > now.getTime() + horizonDays * 86_400_000) continue;
      const fireDay = localToday(new Date(at));
      const when = ev.all_day ? `${dayWords(day, fireDay)}, all day` : `${dayWords(day, fireDay)} at ${ev.start_time}`;
      make('event', ev.id, day, at, `${ev.emoji} ${ev.title}`.trim(), ev.location ? `${when} · ${ev.location}` : when, 'calendar');
    }
  }

  for (const chore of chores.chores) {
    if (!chore.remind || !chore.due_time || !wanted(prefs, chore.assignees ?? [])) continue;
    for (let ahead = 0; ahead <= horizonDays; ahead++) {
      const day = addDays(today, ahead);
      if (!choreOccursOn(chore, day)) continue;
      const key = `${chore.id}:${day}`;
      const inst = chores.instances[jobKey(chore, day)];
      if (chores.reminded[key] || (inst && (inst.status === 'done' || inst.status === 'approved'))) continue;
      const [h, m] = chore.due_time.split(':').map(Number);
      const p = parts(day);
      const at = new Date(p.year, p.month - 1, p.day, h, m).getTime();
      if (at <= now.getTime() || at > now.getTime() + horizonDays * 86_400_000) continue;
      make('chore', chore.id, day, at, `${chore.emoji} ${chore.name}`.trim(), chore.points ? `Due now · ${chore.points} point${chore.points === 1 ? '' : 's'}` : 'Due now', 'chores');
    }
  }

  out.sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1));
  return out.slice(0, max);
}

/** What to cancel and what to schedule so the phone ends up with exactly the plan. */
export function diffSchedule(planned: Planned[], existingIds: string[]): { cancel: string[]; add: Planned[] } {
  const have = new Set(existingIds);
  const want = new Set(planned.map(p => p.id));
  return { cancel: existingIds.filter(id => !want.has(id)), add: planned.filter(p => !have.has(p.id)) };
}

export function parsePrefs(json: string | null): ReminderPrefs {
  if (!json) return { ...DEFAULT_REMINDERS };
  try {
    const v = JSON.parse(json);
    return { on: v?.on !== false, people: Array.isArray(v?.people) ? v.people.filter((x: unknown) => typeof x === 'string') : [] };
  } catch { return { ...DEFAULT_REMINDERS }; }
}
