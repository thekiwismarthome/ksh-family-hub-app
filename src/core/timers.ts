// Cooking timers: the rules, with no phone code, so they are tested in Node. The phone side is data/timers.ts.
//
// A running timer stores when it ends (`endsAt`, ms since 1970), so it keeps time while the app is closed; a paused one
// stores how many seconds were left. Times in a recipe's method ("simmer for 10 minutes") become buttons that start a
// timer, as in the hub.

export type Timer = {
  id: string;
  label: string;
  /** Seconds it was set for (grows with "+1 min"). */
  total: number;
  /** When it ends, while running; null while paused. */
  endsAt: number | null;
  /** Seconds left, while paused. */
  left: number;
  /** The recipe it was started from, if any. */
  recipeId?: string;
  /** Set when it lives on a voice satellite's timer list in Home Assistant (so it rings there, not on this phone). */
  remote?: { entity: string; id: string; device: string };
};

export const QUICK_MINUTES = [1, 3, 5, 10, 15, 20, 30, 45, 60];
export const MAX_SECONDS = 24 * 3600;

export function newTimer(id: string, label: string, seconds: number, now: number, recipeId?: string): Timer {
  const total = Math.max(1, Math.min(MAX_SECONDS, Math.round(seconds)));
  return { id, label: label.trim() || defaultLabel(total), total, endsAt: now + total * 1000, left: total, ...(recipeId ? { recipeId } : {}) };
}

export function defaultLabel(seconds: number): string {
  return `${clock(seconds, true)} timer`;
}

/** Seconds left (0 once it has gone off). */
export function remaining(t: Timer, now: number): number {
  if (t.endsAt == null) return t.left;
  return Math.max(0, Math.ceil((t.endsAt - now) / 1000));
}

export const running = (t: Timer): boolean => t.endsAt != null;
export const finished = (t: Timer, now: number): boolean => t.endsAt != null && t.endsAt <= now;

export function pause(t: Timer, now: number): Timer {
  return t.endsAt == null || finished(t, now) ? t : { ...t, endsAt: null, left: remaining(t, now) };
}

export function resume(t: Timer, now: number): Timer {
  return t.endsAt != null ? t : { ...t, endsAt: now + t.left * 1000 };
}

/** Add (or take off, with a negative number) time. A timer that has gone off starts again with the time added. */
export function addTime(t: Timer, seconds: number, now: number): Timer {
  const left = Math.max(1, Math.min(MAX_SECONDS, remaining(t, now) + seconds));
  const total = Math.max(t.total + seconds, left);
  return t.endsAt == null ? { ...t, total, left } : { ...t, total, left, endsAt: now + left * 1000 };
}

/** Order for showing: going off first, then running soonest first, then paused. */
export function sorted(timers: Timer[], now: number): Timer[] {
  const rank = (t: Timer) => (finished(t, now) ? 0 : running(t) ? 1 : 2);
  return [...timers].sort((a, b) => rank(a) - rank(b) || remaining(a, now) - remaining(b, now));
}

/** 75 → "1:15", 3725 → "1:02:05". With `words`: "1 min 15 s", "1 hr 2 min", "10 min". */
export function clock(seconds: number, words = false): string {
  const s = Math.max(0, Math.round(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (words) {
    const parts = [h ? `${h} hr` : '', m ? `${m} min` : '', sec && !h ? `${sec} s` : ''].filter(Boolean);
    return parts.join(' ') || '0 s';
  }
  const pad = (n: number) => String(n).padStart(2, '0');
  return h ? `${h}:${pad(m)}:${pad(sec)}` : `${m}:${pad(sec)}`;
}

// ---- times in a recipe's method ---------------------------------------------------------------------------------

const UNIT = String.raw`(?:hours?|hrs?|h|minutes?|mins?|m|seconds?|secs?|s)\b`;
// "10 minutes", "1 hour 30 minutes", "1 1/2 hours", "1.5 hours", "10-12 minutes" (the longer time), "1 hr and 5 mins"
const TIME_RE = new RegExp(String.raw`(\d+(?:[.,]\d+)?(?:\s+\d\/\d)?)(?:\s*(?:-|–|to)\s*(\d+(?:[.,]\d+)?))?\s*(${UNIT})(?:\s*(?:and\s*)?(\d+)\s*(minutes?|mins?|m)\b)?`, 'gi');

function amount(text: string): number {
  const [whole, frac] = text.split(/\s+/);
  let n = parseFloat(whole.replace(',', '.'));
  if (frac) {
    const [a, b] = frac.split('/').map(Number);
    if (b) n += a / b;
  }
  return n;
}

function unitSeconds(unit: string): number {
  const u = unit.toLowerCase();
  if (u.startsWith('h')) return 3600;
  if (u.startsWith('m')) return 60;
  return 1;
}

export type MethodPart = { text: string; seconds?: number };

/**
 * A method step cut into plain text and times: "Simmer for 10 minutes." →
 * [{text: 'Simmer for '}, {text: '10 minutes', seconds: 600}, {text: '.'}]. A range ("10-12 minutes") uses the longer
 * time. A lone letter counts only straight after the number ("20m"), so "5 m of string" stays a length.
 */
export function methodParts(step: string): MethodPart[] {
  const out: MethodPart[] = [];
  let last = 0;
  for (const m of step.matchAll(TIME_RE)) {
    const [whole, first, upper, unit, extra] = m;
    const short = /^[hms]$/i.test(unit);
    // a lone letter only counts right after the number ("20m"): "5 m of string" is a length, not a time
    if (short && !/^\d+(?:[.,]\d+)?[hms]$/i.test(whole)) continue;
    let seconds = amount(upper ?? first) * unitSeconds(unit);
    if (extra) seconds += Number(extra) * 60;
    seconds = Math.round(seconds);
    if (!(seconds > 0) || seconds > MAX_SECONDS) continue;
    const at = m.index ?? 0;
    if (at > last) out.push({ text: step.slice(last, at) });
    out.push({ text: whole, seconds });
    last = at + whole.length;
  }
  if (last < step.length) out.push({ text: step.slice(last) });
  return out.length ? out : [{ text: step }];
}

// ---- timers on voice satellites (Home Assistant 2026.12 "timer list" entities) -------------------------------------
// A satellite (Voice Preview Edition, Kiosk Satellite, …) keeps its timers, voice ones included, in a timer list entity.
// A timer started on one rings on that satellite. These turn Home Assistant's answers into the Timer shape above.

export type Device = { entity: string; name: string };

/** "Kitchen Tablet Timers" → "Kitchen Tablet". */
export function deviceName(friendly: unknown, entity: string): string {
  const raw = typeof friendly === 'string' && friendly.trim() ? friendly : entity.replace(/^timer_list\./, '').replace(/_/g, ' ');
  return raw.replace(/\s+timers?$/i, '').trim().slice(0, 60) || raw.slice(0, 60);
}

/** The timer lists Home Assistant has, out of its list of states (empty before 2026.12 or with no satellites). */
export function devicesFrom(states: unknown): Device[] {
  if (!Array.isArray(states)) return [];
  return states.filter((s: any) => typeof s?.entity_id === 'string' && s.entity_id.startsWith('timer_list.'))
    .map((s: any) => ({ entity: s.entity_id as string, name: deviceName(s.attributes?.friendly_name, s.entity_id) }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** "HH:MM:SS", the way the timer_list actions want a duration. */
export function hms(seconds: number): string {
  const s = Math.max(1, Math.min(MAX_SECONDS, Math.round(seconds)));
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
}

/** The running and paused timers in the answer of timer_list.get_timers (finished and cancelled ones are history). */
export function satelliteTimers(response: unknown, devices: Device[]): Timer[] {
  const out: Timer[] = [];
  for (const [entity, body] of Object.entries((response ?? {}) as Record<string, any>)) {
    const device = devices.find(d => d.entity === entity)?.name ?? deviceName(null, entity);
    for (const t of Array.isArray(body?.timers) ? body.timers : []) {
      if ((t?.status !== 'active' && t?.status !== 'paused') || typeof t.timer_id !== 'string') continue;
      const total = Math.max(1, Math.round(Number(t.total_duration) || Number(t.created_duration) || 1));
      const active = t.status === 'active';
      const ends = active && typeof t.finishes_at === 'string' ? Date.parse(t.finishes_at) : NaN;
      const left = Math.max(0, Math.ceil(Number(active ? t.remaining : t.paused_remaining ?? t.remaining) || 0));
      const name = typeof t.name === 'string' ? t.name.trim().slice(0, 80) : '';
      out.push({
        id: `sat-${t.timer_id}`, label: name || defaultLabel(total), total,
        endsAt: active ? (Number.isNaN(ends) ? Date.now() + left * 1000 : ends) : null, left,
        remote: { entity, id: t.timer_id, device },
      });
    }
  }
  return out;
}
