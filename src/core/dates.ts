// Calendar-day helpers on plain "YYYY-MM-DD" strings, matching Python's date: weekday() counts Monday as 0.
const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;

export type Day = string;

export function isValidDay(value: unknown): value is Day {
  if (typeof value !== 'string') return false;
  const m = ISO.exec(value);
  if (!m) return false;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
}

const toUtc = (day: Day) => { const m = ISO.exec(day)!; return Date.UTC(+m[1], +m[2] - 1, +m[3]); };
const fromUtc = (ms: number): Day => new Date(ms).toISOString().slice(0, 10);

export const addDays = (day: Day, n: number): Day => fromUtc(toUtc(day) + n * 86_400_000);
export const diffDays = (a: Day, b: Day): number => Math.round((toUtc(a) - toUtc(b)) / 86_400_000);
/** Monday is 0, Sunday is 6. */
export const weekday = (day: Day): number => (new Date(toUtc(day)).getUTCDay() + 6) % 7;
export const monday = (day: Day): Day => addDays(day, -weekday(day));
export const parts = (day: Day) => { const m = ISO.exec(day)!; return { year: +m[1], month: +m[2], day: +m[3] }; };
export const daysInMonth = (year: number, month: number): number => new Date(Date.UTC(year, month, 0)).getUTCDate();
export const firstOfMonth = (day: Day): Day => `${day.slice(0, 8)}01`;

/** Today's date on this phone's clock. */
export function localToday(now: Date = new Date()): Day {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}

/** The phone's local calendar day of a stored UTC timestamp. */
export function localDayOf(iso: string): Day {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso.slice(0, 10) : localToday(d);
}
