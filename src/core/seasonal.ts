// Home and garden jobs by time of year: the rules of the hub's seasonal suggestions (modules/chores/seasonal.js).
// tests/seasonal.test.ts compares the answers with the hub's own code.
import { addDays, weekday, type Day } from './dates.ts';
import { SEASONAL_JOBS, type SeasonalJob } from './hub-lists.generated.ts';

export const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const SEASONS = ['Spring', 'Summer', 'Autumn', 'Winter'] as const;
export type Season = (typeof SEASONS)[number];
/** A job that was added or skipped stays away this long: past the rest of its time, and back for the next one. */
export const QUIET_DAYS = 240;
export const SEASONAL_POINTS = 3;

export type Handled = Record<string, { how: 'added' | 'skipped'; on: Day }>;

/** Homes north of the equator have the seasons the other way round. Without a latitude from Home Assistant, the region says. */
export const isNorth = (latitude: number | null, region: string): boolean => (latitude !== null ? latitude > 0 : !['AU', 'NZ'].includes(region.toUpperCase()));

const shift = (month: number): number => ((month + 5) % 12) + 1;

/** The jobs with their months as they apply to this home. */
export const jobsFor = (north: boolean): SeasonalJob[] => SEASONAL_JOBS.map(j => ({ ...j, months: north ? j.months.map(shift) : j.months }));

export function seasonOf(month: number, north: boolean): Season {
  const south = north ? shift(month) : month;
  const by: Season[] = ['Summer', 'Summer', 'Autumn', 'Autumn', 'Autumn', 'Winter', 'Winter', 'Winter', 'Spring', 'Spring', 'Spring', 'Summer'];
  return by[south - 1];
}

export const monthsText = (months: number[]): string => (months.length === 1 ? MONTH_NAMES[months[0] - 1] : `${MONTH_NAMES[months[0] - 1]}–${MONTH_NAMES[months[months.length - 1] - 1]}`);

const daysBetween = (from: Day, to: Day): number => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

/** What the family did with this job this time round, if anything. */
export function jobState(handled: Handled | undefined, id: string, today: Day): 'added' | 'skipped' | null {
  const rec = handled?.[id];
  return rec && daysBetween(rec.on, today) < QUIET_DAYS ? rec.how : null;
}

/** The jobs to suggest today: in season and not yet added or skipped. */
export function suggestions(handled: Handled | undefined, today: Day, north: boolean): SeasonalJob[] {
  const month = Number(today.slice(5, 7));
  return jobsFor(north).filter(j => j.months.includes(month) && !jobState(handled, j.id, today));
}

/** Everything, grouped by season, starting with the current one. */
export function bySeason(today: Day, north: boolean): { season: Season; jobs: SeasonalJob[] }[] {
  const now = SEASONS.indexOf(seasonOf(Number(today.slice(5, 7)), north));
  const jobs = jobsFor(north);
  return SEASONS.map((_, i) => SEASONS[(now + i) % 4]).map(season => ({ season, jobs: jobs.filter(j => seasonOf(j.months[0], north) === season) }));
}

/** The coming Saturday (today, on a weekend). */
export const comingWeekend = (today: Day): Day => (weekday(today) < 5 ? addDays(today, 5 - weekday(today)) : today);

/** When a job added now is due: this coming weekend if it is in season, else the first weekend of its next month. */
export function nextDate(months: number[], today: Day): Day {
  const [year, month] = today.split('-').map(Number);
  if (months.includes(month)) return comingWeekend(today);
  const ahead = Math.min(...months.map(m => (m - month + 12) % 12));
  return comingWeekend(new Date(Date.UTC(year, month - 1 + ahead, 1)).toISOString().slice(0, 10));
}
