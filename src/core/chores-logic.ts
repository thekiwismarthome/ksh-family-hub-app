// The Chores rules: a port of the Home Assistant integration's chores/logic.py, so both give the same answers and the
// app can keep (and later sync) the very same document. `data` is one plain object:
//   chores, routines, instances {"<chore>:<date>": {...}}, gens, runs {"<routine>:<date>:<person>": {steps, completed_at}},
//   ledger [{id, key, person_id, points, reason, at, kind}], reminded, celebrations, rewards, redemptions,
//   pocket {person: {...}}, pocket_history
// tests/golden.test.ts replays a scenario recorded from the Python original and demands identical results.
import { addDays, daysInMonth, diffDays, firstOfMonth, isValidDay, localDayOf, monday, parts, weekday, type Day } from './dates.ts';

export const ROLE_ADULT = 'adult';
export const ROLE_CHILD = 'child';
export const ROLE_GUEST = 'guest';
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export type ErrorCode = 'invalid_format' | 'not_found' | 'unauthorized' | 'conflict';

export class ChoreError extends Error {
  code: ErrorCode;
  constructor(message: string, code: ErrorCode = 'invalid_format') { super(message); this.code = code; }
}

export type Actor = { id: string; role: string };
export type Recurrence = { type: 'daily' } | { type: 'weekly'; days: number[]; any?: boolean } | { type: 'once'; date: Day }
  | { type: 'custom'; every: number; unit: 'day' | 'week' | 'month'; start: Day; days?: number[]; any?: boolean };
export type Chore = {
  id: string; name: string; emoji: string; points: number; assignees: string[]; start: Day; recurrence: Recurrence;
  due_time: string | null; remind: boolean; requires_approval: boolean; notes: string; active: boolean;
};
export type Step = { id: string; text: string; emoji: string; days: number[] };
export type Routine = { id: string; name: string; emoji: string; kind: 'morning' | 'evening' | 'custom'; points: number; assignees: string[]; steps: Step[]; active: boolean };
export type Instance = { status: string; done_by?: string; done_at?: string; approved_by?: string; approved_at?: string; points: number; gen: number; note?: string };
export type LedgerEntry = { id: string; key: string; person_id: string; points: number; reason: string; at: string; kind: string };
export type Reward = { id: string; name: string; emoji: string; cost: number; active: boolean };
export type Redemption = { id: string; reward_id: string; name: string; emoji: string; cost: number; person_id: string; status: string; at: string; decided_by?: string; decided_at?: string };
export type PocketRule = { enabled: boolean; period: 'week' | 'month'; points: number; amount: number; account: 'cash' | 'bank'; since: Day | null; settled: Day | null };
export type PocketHistory = { person_id: string; start: Day; end: Day; earned: number; target: number; amount: number; paid: boolean; account: string };
export type Item = { until?: Day; chore_id: string; date: Day; status: string; done_by: string | null; approved_by: string | null; points: number; note: string | null };
export type Run = { steps: string[]; completed_at: string | null };

export type Seasonal = { enabled: boolean; handled: Record<string, { how: 'added' | 'skipped'; on: Day }> };

export type ChoresData = {
  chores: Chore[]; routines: Routine[]; instances: Record<string, Instance>; gens: Record<string, number>;
  runs: Record<string, Run>; ledger: LedgerEntry[]; reminded: Record<string, boolean>; celebrations: Record<string, string>;
  rewards: Reward[]; redemptions: Redemption[]; pocket: Record<string, PocketRule>; pocket_history: PocketHistory[];
  /** What the family did with the seasonal suggestions. Not there until something has been done. */
  seasonal?: Seasonal;
};
type Raw = Record<string, any>;

// ---- small helpers that behave like Python's -------------------------------------------------------------------------
let idGenerator: () => string = () => Array.from({ length: 12 }, () => Math.floor(Math.random() * 16).toString(16)).join('');
/** The tests give ids a fixed order. */
export const setIdGenerator = (fn: (() => string) | null) => { idGenerator = fn ?? (() => Array.from({ length: 12 }, () => Math.floor(Math.random() * 16).toString(16)).join('')); };
export const newId = (): string => idGenerator();

/** s[:n] counted in characters (code points), so an emoji is one. */
const cut = (s: string, n: number): string => Array.from(s).slice(0, n).join('');
const str = (v: unknown): string => (v === undefined || v === null ? 'None' : String(v));
const toInt = (v: unknown): number => {
  const n = typeof v === 'number' ? Math.trunc(v) : parseInt(String(v), 10);
  if (!Number.isFinite(n)) throw new ChoreError('Check the number');
  return n;
};
const get = <T,>(raw: Raw, key: string, fallback: T): any => (raw[key] !== undefined ? raw[key] : fallback);
/** dict.fromkeys(...) de-duplication, order kept */
const unique = (items: string[]): string[] => [...new Set(items)];
const sortedNums = (items: unknown[], min: number, max: number): number[] =>
  [...new Set(items.map(toInt).filter(d => d >= min && d <= max))].sort((a, b) => a - b);

export function emptyData(): ChoresData {
  return { chores: [], routines: [], instances: {}, gens: {}, runs: {}, ledger: [], reminded: {}, celebrations: {}, rewards: [], redemptions: [], pocket: {}, pocket_history: [] };
}

export function parseDate(value: unknown): Day {
  if (!isValidDay(value)) throw new ChoreError('Not a valid date');
  return value;
}

// ---- recurrence ------------------------------------------------------------------------------------------------------
export function occursOn(chore: Chore, day: Day): boolean {
  if (chore.active === false) return false;
  const rec: any = chore.recurrence ?? { type: 'daily' };
  const kind = rec.type ?? 'daily';
  if (kind === 'once') return day === parseDate(rec.date);
  const start = parseDate(chore.start || day);
  if (day < start) return false;
  if (kind === 'daily') return true;
  if (kind === 'weekly') return (rec.days?.length ? rec.days : [weekday(start)]).includes(weekday(day));
  if (kind === 'custom') {
    const every = Math.max(1, toInt(rec.every ?? 1));
    const base = parseDate(rec.start || chore.start || day);
    if (day < base) return false;
    const unit = rec.unit ?? 'day';
    if (unit === 'day') return diffDays(day, base) % every === 0;
    if (unit === 'week') {
      const weeks = Math.floor(diffDays(monday(day), monday(base)) / 7);
      return weeks % every === 0 && (rec.days?.length ? rec.days : [weekday(base)]).includes(weekday(day));
    }
    if (unit === 'month') {
      const d = parts(day), b = parts(base);
      const months = (d.year - b.year) * 12 + d.month - b.month;
      return months % every === 0 && d.day === Math.min(b.day, daysInMonth(d.year, d.month));
    }
  }
  return false;
}

/** The first and last day of the job due on `day`. Normally just that day; a weekly chore marked `any` ("a weekend job")
 *  is one job per week, done on any one of its days. The first day names it: its record is kept under that day. */
export function jobWindow(chore: Chore, day: Day): [Day, Day] {
  const rec: any = chore.recurrence ?? {};
  if (!rec.any) return [day, day];
  const probe = { ...chore, active: true };            // a chore switched off still has to find the records it already has
  const first = monday(day);
  const days = Array.from({ length: 7 }, (_, n) => addDays(first, n)).filter(d => occursOn(probe, d));
  return days.includes(day) ? [days[0], days[days.length - 1]] : [day, day];
}

export function cleanRecurrence(rec: Raw | null | undefined, defaultStart?: Day | null): Recurrence {
  rec = rec || {};
  const kind = rec.type ?? 'daily';
  if (kind === 'daily') return { type: 'daily' };
  const days = sortedNums(rec.days ?? [], 0, 6);
  const onceAWeek = rec.any && days.length > 1 ? { any: true } : {};
  if (kind === 'weekly') return { type: 'weekly', days, ...onceAWeek };
  if (kind === 'once') return { type: 'once', date: parseDate(rec.date) };
  if (kind === 'custom') {
    const unit = rec.unit ?? 'day';
    if (!['day', 'week', 'month'].includes(unit)) throw new ChoreError('Repeat must be days, weeks or months');
    const out: any = { type: 'custom', every: Math.max(1, Math.min(toInt(rec.every ?? 1), 365)), unit, start: parseDate(rec.start || defaultStart) };
    if (unit === 'week') Object.assign(out, { days }, onceAWeek);
    return out;
  }
  throw new ChoreError('Repeat must be daily, weekly or custom');
}

export function cleanChore(raw: Raw, today: Day, existing?: Chore | null): Chore {
  const chore: any = { ...(existing ?? { id: newId(), active: true, start: today }) };
  const name = str(get(raw, 'name', chore.name ?? '')).trim();
  if (!name || Array.from(name).length > 80) throw new ChoreError('Give the chore a name (up to 80 characters)');
  chore.name = name;
  chore.emoji = cut(str(get(raw, 'emoji', chore.emoji ?? '✅')), 8) || '✅';
  chore.points = Math.max(0, Math.min(toInt(get(raw, 'points', chore.points ?? 1)), 1000));
  chore.assignees = unique((get(raw, 'assignees', chore.assignees ?? []) as unknown[]).map(a => String(a)));
  if (raw.start) chore.start = parseDate(raw.start);
  chore.recurrence = cleanRecurrence(get(raw, 'recurrence', chore.recurrence), chore.start);
  if (chore.recurrence.type === 'once') chore.start = chore.recurrence.date;
  const due = get(raw, 'due_time', chore.due_time);
  if (due === null || due === undefined || due === '') chore.due_time = null;
  else if (TIME_RE.test(String(due))) chore.due_time = String(due);
  else throw new ChoreError('Due time must look like 17:30');
  chore.remind = Boolean(get(raw, 'remind', chore.remind ?? true)) && Boolean(chore.due_time);
  chore.requires_approval = Boolean(get(raw, 'requires_approval', chore.requires_approval ?? true));
  chore.notes = cut(str(get(raw, 'notes', chore.notes ?? '')), 200);
  chore.active = Boolean(get(raw, 'active', chore.active ?? true));
  return chore as Chore;
}

// ---- points ledger: every award has a key, and a key pays out once ---------------------------------------------------
export function award(data: ChoresData, key: string, personId: string, points: number, reason: string, now: string, kind = 'chore'): boolean {
  if (points === 0 || data.ledger.some(e => e.key === key)) return false;
  data.ledger.push({ id: newId(), key, person_id: personId, points, reason, at: now, kind });
  return true;
}

export function balances(data: ChoresData): Record<string, number> {
  const out: Record<string, number> = {};
  for (const e of data.ledger) out[e.person_id] = (out[e.person_id] ?? 0) + e.points;
  return out;
}

export const history = (data: ChoresData, limit = 40): LedgerEntry[] => data.ledger.slice(-limit).reverse();

// ---- chores ----------------------------------------------------------------------------------------------------------
const keyOf = (choreId: string, day: Day) => `${choreId}:${day}`;
/** The key of the record for the job due on `day` (shared by all the days of a weekend job). */
export const jobKey = (chore: Chore, day: Day): string => keyOf(chore.id, jobWindow(chore, day)[0]);
/** The same, from an id. A chore that has since been deleted keeps its plain key. */
function jobKeyFor(data: ChoresData, choreId: string, day: Day): string {
  const chore = data.chores.find(c => c.id === choreId);
  return chore ? jobKey(chore, day) : keyOf(choreId, day);
}

export function canDo(chore: Chore, actor: Actor): boolean {
  if (actor.role === ROLE_ADULT) return true;
  const assignees = chore.assignees ?? [];
  if (!assignees.length) return actor.role !== ROLE_GUEST;
  return assignees.includes(actor.id);
}

function itemOf(chore: Chore, day: Day, inst?: Instance): Item {
  return {
    ...((chore.recurrence as any)?.any ? { until: jobWindow(chore, day)[1] } : {}),
    chore_id: chore.id, date: day, status: inst ? inst.status : 'open', done_by: inst?.done_by ?? null,
    approved_by: inst?.approved_by ?? null, points: inst?.points ?? 0, note: inst?.note ?? null,
  };
}

export const dayItems = (data: ChoresData, day: Day): Item[] =>
  data.chores.filter(c => occursOn(c, day)).map(c => itemOf(c, day, data.instances[jobKey(c, day)]));

/** Chores due on an earlier day that are still not done. */
export function overdueItems(data: ChoresData, today: Day, lookback = 7): Item[] {
  const out: Item[] = [];
  for (let back = 1; back <= lookback; back++) {
    const day = addDays(today, -back);
    for (const chore of data.chores) {
      if (!occursOn(chore, day)) continue;
      const last = jobWindow(chore, day)[1];
      if (day !== last || last >= today) continue;       // a weekend job is late once, and only after its last day
      const item = itemOf(chore, day, data.instances[jobKey(chore, day)]);
      if (item.status === 'open' || item.status === 'rejected') out.push(item);
    }
  }
  return out;
}

export function rangeItems(data: ChoresData, start: Day, end: Day): Item[] {
  const out: Item[] = [];
  for (let n = 0; n <= Math.min(diffDays(end, start), 120); n++) out.push(...dayItems(data, addDays(start, n)));
  return out;
}

export function pending(data: ChoresData): { chore_id: string; date: Day; status: string; done_by?: string; done_at?: string }[] {
  const out: { chore_id: string; date: Day; status: string; done_by?: string; done_at?: string }[] = [];
  for (const [key, inst] of Object.entries(data.instances)) {
    if (inst.status === 'done') {
      const i = key.indexOf(':');
      out.push({ chore_id: key.slice(0, i), date: key.slice(i + 1), status: 'done', done_by: inst.done_by, done_at: inst.done_at });
    }
  }
  return out.sort((a, b) => ((b.done_at ?? '') < (a.done_at ?? '') ? -1 : (b.done_at ?? '') > (a.done_at ?? '') ? 1 : 0));
}

function getChore(data: ChoresData, id: string): Chore {
  const chore = data.chores.find(c => c.id === id);
  if (!chore) throw new ChoreError('That chore no longer exists', 'not_found');
  return chore;
}

export function complete(data: ChoresData, choreId: string, day: Day, actor: Actor, now: string): { status: string; awarded: boolean } {
  const chore = getChore(data, choreId);
  if (!occursOn(chore, day)) throw new ChoreError('That chore is not due on this day');
  if (!canDo(chore, actor)) throw new ChoreError('That chore is not assigned to you', 'unauthorized');
  const key = jobKey(chore, day);
  const existing = data.instances[key];
  if (existing && (existing.status === 'done' || existing.status === 'approved')) throw new ChoreError('Already done', 'conflict');
  data.gens[key] = (data.gens[key] ?? 0) + 1;
  const gen = data.gens[key];
  const needsApproval = (chore.requires_approval ?? true) && actor.role !== ROLE_ADULT;
  const inst: Instance = { status: 'done', done_by: actor.id, done_at: now, gen, points: 0 };
  data.instances[key] = inst;
  let awarded = false;
  if (!needsApproval) {
    Object.assign(inst, { status: 'approved', approved_by: actor.id, approved_at: now });
    awarded = pay(data, key, chore, inst, actor.id, now);
  }
  return { status: inst.status, awarded };
}

function pay(data: ChoresData, key: string, chore: Chore, inst: Instance, personId: string, now: string): boolean {
  const paid = award(data, `chore:${key}:${inst.gen}`, personId, chore.points ?? 0, `${chore.emoji ?? ''} ${chore.name}`.trim(), now);
  if (paid) inst.points = chore.points ?? 0;
  return paid;
}

export function approve(data: ChoresData, choreId: string, day: Day, actor: Actor, now: string): { status: string; awarded: boolean } {
  if (actor.role !== ROLE_ADULT) throw new ChoreError('Only an adult can approve', 'unauthorized');
  const chore = getChore(data, choreId);
  const key = jobKey(chore, day);
  const inst = data.instances[key];
  if (!inst || inst.status !== 'done') throw new ChoreError('Nothing to approve', 'conflict');
  if (inst.done_by === actor.id) throw new ChoreError('Someone else has to approve your chore', 'unauthorized');
  Object.assign(inst, { status: 'approved', approved_by: actor.id, approved_at: now });
  return { status: 'approved', awarded: pay(data, key, chore, inst, inst.done_by!, now) };
}

export function reject(data: ChoresData, choreId: string, day: Day, actor: Actor, note = ''): { status: string } {
  if (actor.role !== ROLE_ADULT) throw new ChoreError('Only an adult can send a chore back', 'unauthorized');
  const key = jobKeyFor(data, choreId, day);
  const inst = data.instances[key];
  if (!inst || inst.status !== 'done') throw new ChoreError('Nothing to send back', 'conflict');
  data.instances[key] = { status: 'rejected', note: cut(String(note), 120), gen: inst.gen ?? 0, points: 0 };
  return { status: 'rejected' };
}

/** Undo a completion: the person who did it can take back one that is waiting; an adult can undo an approved one. */
export function reopen(data: ChoresData, choreId: string, day: Day, actor: Actor, now: string): { status: string } {
  const key = jobKeyFor(data, choreId, day);
  const inst = data.instances[key];
  if (!inst || (inst.status !== 'done' && inst.status !== 'approved')) throw new ChoreError('Nothing to undo', 'conflict');
  if (inst.status === 'done') {
    if (actor.role !== ROLE_ADULT && inst.done_by !== actor.id) throw new ChoreError('Only the person who did it can take it back', 'unauthorized');
  } else if (actor.role !== ROLE_ADULT) throw new ChoreError('Only an adult can undo an approved chore', 'unauthorized');
  if (inst.points) {
    award(data, `rev:chore:${key}:${inst.gen}`, inst.done_by!, -inst.points, `Undone: ${getChore(data, choreId).name}`, now, 'reversal');
  }
  delete data.instances[key];
  return { status: 'open' };
}

// ---- routines --------------------------------------------------------------------------------------------------------
export function cleanRoutine(raw: Raw, existing?: Routine | null): Routine {
  const routine: any = { ...(existing ?? { id: newId(), active: true }) };
  const name = str(get(raw, 'name', routine.name ?? '')).trim();
  if (!name || Array.from(name).length > 60) throw new ChoreError('Give the routine a name');
  routine.name = name;
  routine.emoji = cut(str(get(raw, 'emoji', routine.emoji ?? '☀️')), 8);
  const kind = get(raw, 'kind', routine.kind ?? 'custom');
  routine.kind = ['morning', 'evening', 'custom'].includes(kind) ? kind : 'custom';
  routine.points = Math.max(0, Math.min(toInt(get(raw, 'points', routine.points ?? 3)), 1000));
  routine.assignees = unique((get(raw, 'assignees', routine.assignees ?? []) as unknown[]).map(a => String(a)));
  const steps: Step[] = [];
  for (const s of get(raw, 'steps', routine.steps ?? []) as Raw[]) {
    const text = cut(str(s.text ?? '').trim(), 60);
    if (text) {
      const days = sortedNums(s.days ?? [], 0, 6);
      steps.push({ id: String(s.id || newId()), text, emoji: cut(str(s.emoji ?? ''), 8), days: days.length === 7 ? [] : days });
    }
  }
  if (!steps.length) throw new ChoreError('Add at least one step');
  routine.steps = steps.slice(0, 20);
  routine.active = Boolean(get(raw, 'active', routine.active ?? true));
  return routine as Routine;
}

function getRoutine(data: ChoresData, id: string): Routine {
  const routine = data.routines.find(r => r.id === id);
  if (!routine) throw new ChoreError('That routine no longer exists', 'not_found');
  return routine;
}

export const stepsForDay = (routine: Routine, day: Day): Step[] =>
  (routine.steps ?? []).filter(s => !s.days?.length || s.days.includes(weekday(day)));

export function routineFor(routine: Routine, actor: Actor): boolean {
  const assignees = routine.assignees ?? [];
  return actor.role === ROLE_ADULT || (!assignees.length && actor.role !== ROLE_GUEST) || assignees.includes(actor.id);
}

export const runKey = (routineId: string, day: Day, personId: string) => `${routineId}:${day}:${personId}`;

/** Tick (or untick) a step. `target` is who it is for when an adult ticks it for someone else. */
export function routineStep(data: ChoresData, routineId: string, day: Day, actor: Actor, stepId: string, done: boolean, now: string, target?: Actor | null):
  { steps: string[]; completed: boolean; awarded: boolean; person_id: string } {
  const routine = getRoutine(data, routineId);
  const who = target ?? actor;
  if (who.id !== actor.id && actor.role !== ROLE_ADULT) throw new ChoreError('Only an adult can tick a routine for someone else', 'unauthorized');
  if (!routineFor(routine, who)) throw new ChoreError('That routine is not assigned to you', 'unauthorized');
  const todays = stepsForDay(routine, day);
  if (!routine.steps.some(s => s.id === stepId)) throw new ChoreError('Unknown step', 'not_found');
  if (!todays.some(s => s.id === stepId)) throw new ChoreError('That step is not part of the routine on this day');
  const key = runKey(routineId, day, who.id);
  const run = (data.runs[key] ||= { steps: [], completed_at: null });
  if (done && !run.steps.includes(stepId)) run.steps.push(stepId);
  else if (!done && run.steps.includes(stepId)) run.steps.splice(run.steps.indexOf(stepId), 1);
  let awarded = false;
  if (todays.length && todays.every(s => run.steps.includes(s.id)) && !run.completed_at) {
    run.completed_at = now;
    awarded = award(data, `routine:${key}`, who.id, routine.points ?? 0, `${routine.emoji ?? ''} ${routine.name}`.trim(), now, 'routine');
  }
  return { steps: [...run.steps], completed: Boolean(run.completed_at), awarded, person_id: who.id };
}

/** Progress of every routine on `day`, keyed '<routine>:<person>'. */
export function dayRuns(data: ChoresData, day: Day): Record<string, { steps: string[]; completed: boolean }> {
  const out: Record<string, { steps: string[]; completed: boolean }> = {};
  const suffix = `:${day}:`;
  for (const [key, run] of Object.entries(data.runs)) {
    const i = key.indexOf(suffix);
    if (i >= 0) out[`${key.slice(0, i)}:${key.slice(i + suffix.length)}`] = { steps: run.steps, completed: Boolean(run.completed_at) };
  }
  return out;
}

export const CELEBRATIONS = ['tape', 'fireworks', 'balloons', 'stars', 'off'] as const;
export const DEFAULT_CELEBRATION = 'tape';
export const celebrationFor = (data: ChoresData, personId: string): string => data.celebrations?.[personId] ?? DEFAULT_CELEBRATION;
export function setCelebration(data: ChoresData, personId: string, style: string): void {
  if (!(CELEBRATIONS as readonly string[]).includes(style)) throw new ChoreError('Pick one of the celebrations');
  (data.celebrations ||= {})[personId] = style;
}

// ---- spending points: rewards and requests ---------------------------------------------------------------------------
export function cleanReward(raw: Raw, existing?: Reward | null): Reward {
  const reward: any = { ...(existing ?? { id: newId(), active: true }) };
  const name = str(get(raw, 'name', reward.name ?? '')).trim();
  if (!name || Array.from(name).length > 60) throw new ChoreError('Give the reward a name');
  reward.name = name;
  reward.emoji = cut(str(get(raw, 'emoji', reward.emoji ?? '🎁')), 8) || '🎁';
  const cost = toInt(get(raw, 'cost', reward.cost ?? 10));
  if (cost < 1 || cost > 100000) throw new ChoreError('A reward costs between 1 and 100000 points');
  reward.cost = cost;
  reward.active = Boolean(get(raw, 'active', reward.active ?? true));
  return reward as Reward;
}

function getRedemption(data: ChoresData, id: string): Redemption {
  const red = data.redemptions.find(r => r.id === id);
  if (!red) throw new ChoreError('That request no longer exists', 'not_found');
  return red;
}

/** Points that can still be spent: the balance minus what is already asked for and waiting. */
export function freePoints(data: ChoresData, personId: string): number {
  const held = data.redemptions.filter(r => r.person_id === personId && r.status === 'requested').reduce((n, r) => n + r.cost, 0);
  return (balances(data)[personId] ?? 0) - held;
}

export function requestReward(data: ChoresData, rewardId: string, actor: Actor, now: string): { redemption: Redemption; status: string } {
  if (actor.role === ROLE_GUEST) throw new ChoreError('Guests cannot spend points', 'unauthorized');
  const reward = data.rewards.find(r => r.id === rewardId && (r.active ?? true));
  if (!reward) throw new ChoreError('That reward is not available', 'not_found');
  if (freePoints(data, actor.id) < reward.cost) throw new ChoreError('Not enough points yet');
  const red: Redemption = { id: newId(), reward_id: reward.id, name: reward.name, emoji: reward.emoji, cost: reward.cost, person_id: actor.id, status: 'requested', at: now };
  data.redemptions.push(red);
  if (actor.role === ROLE_ADULT) return approveRedemption(data, red.id, actor, now, true);   // an adult does not wait for someone else
  return { redemption: red, status: 'requested' };
}

export function approveRedemption(data: ChoresData, rid: string, actor: Actor, now: string, selfOk = false): { redemption: Redemption; status: string } {
  if (actor.role !== ROLE_ADULT) throw new ChoreError('Only an adult can approve this', 'unauthorized');
  const red = getRedemption(data, rid);
  if (red.status !== 'requested') throw new ChoreError('That request was already answered', 'conflict');
  if (red.person_id === actor.id && !selfOk) throw new ChoreError('Someone else has to approve your request', 'unauthorized');
  if ((balances(data)[red.person_id] ?? 0) < red.cost) throw new ChoreError('They do not have enough points any more');
  award(data, `reward:${rid}`, red.person_id, -red.cost, `${red.emoji} ${red.name}`.trim(), now, 'reward');
  Object.assign(red, { status: 'approved', decided_by: actor.id, decided_at: now });
  return { redemption: red, status: 'approved' };
}

export function declineRedemption(data: ChoresData, rid: string, actor: Actor, now: string): { redemption: Redemption; status: string } {
  if (actor.role !== ROLE_ADULT) throw new ChoreError('Only an adult can answer this', 'unauthorized');
  const red = getRedemption(data, rid);
  if (red.status !== 'requested') throw new ChoreError('That request was already answered', 'conflict');
  Object.assign(red, { status: 'declined', decided_by: actor.id, decided_at: now });
  return { redemption: red, status: 'declined' };
}

export function cancelRedemption(data: ChoresData, rid: string, actor: Actor): { cancelled: boolean } {
  const red = getRedemption(data, rid);
  if (red.status !== 'requested' || (red.person_id !== actor.id && actor.role !== ROLE_ADULT)) throw new ChoreError('That request cannot be taken back', 'unauthorized');
  data.redemptions.splice(data.redemptions.indexOf(red), 1);
  return { cancelled: true };
}

// ---- pocket money ----------------------------------------------------------------------------------------------------
export const EARNED_KINDS = ['chore', 'routine', 'reversal'];   // counts towards pocket money (not bonuses or spending)
export const POCKET_PERIODS = ['week', 'month'];
export const POCKET_ACCOUNTS = ['cash', 'bank'];

export const periodStart = (period: string, day: Day): Day => (period === 'week' ? monday(day) : firstOfMonth(day));
export function nextPeriodStart(period: string, day: Day): Day {
  if (period === 'week') return addDays(monday(day), 7);
  const { year, month } = parts(day);
  return `${year + (month === 12 ? 1 : 0)}-${String((month % 12) + 1).padStart(2, '0')}-01`;
}

export function cleanPocket(raw: Raw, existing: PocketRule | null | undefined, today: Day): PocketRule {
  const cur: any = { ...(existing ?? { enabled: false, period: 'week', points: 20, amount: 500, account: 'bank', since: null, settled: null }) };
  const period = raw.period ?? cur.period;
  if (!POCKET_PERIODS.includes(period)) throw new ChoreError('Pocket money is paid weekly or monthly');
  const account = raw.account ?? cur.account;
  if (!POCKET_ACCOUNTS.includes(account)) throw new ChoreError('Pay into Cash or Bank');
  const points = toInt(raw.points ?? cur.points);
  const amount = toInt(raw.amount ?? cur.amount);
  if (points < 1 || points > 100000 || amount < 0 || amount > 10_000_000) throw new ChoreError('Check the points and the amount');
  const enabled = Boolean(raw.enabled ?? cur.enabled);
  // Switching it on, or changing the period, starts from the next full week or month so nothing is paid backwards
  if (enabled && (!cur.enabled || period !== cur.period || !cur.since)) { cur.since = today; cur.settled = null; }
  Object.assign(cur, { enabled, period, points, amount, account });
  return cur as PocketRule;
}

function firstPeriod(cfg: PocketRule): Day {
  const since = cfg.since!;
  const start = periodStart(cfg.period, since);
  return start === since ? start : nextPeriodStart(cfg.period, since);
}

export function earnedIn(data: ChoresData, personId: string, start: Day, end: Day, toLocal: (iso: string) => Day = localDayOf): number {
  return data.ledger.filter(e => e.person_id === personId && EARNED_KINDS.includes(e.kind) && start <= toLocal(e.at) && toLocal(e.at) < end)
    .reduce((n, e) => n + e.points, 0);
}

export type PocketResult = { person_id: string; start: Day; end: Day; earned: number; target: number; amount: number; account: string; paid: boolean; key: string };

/** Finished weeks or months not settled yet, and whether each earned its pocket money. */
export function pocketDue(data: ChoresData, today: Day, toLocal: (iso: string) => Day = localDayOf, maxPeriods = 8): PocketResult[] {
  const out: PocketResult[] = [];
  for (const [pid, cfg] of Object.entries(data.pocket ?? {})) {
    if (!cfg.enabled || !cfg.since) continue;
    let start = cfg.settled ? parseDate(cfg.settled) : firstPeriod(cfg);
    for (let i = 0; i < maxPeriods; i++) {
      const end = nextPeriodStart(cfg.period, start);
      if (end > today) break;
      const earned = earnedIn(data, pid, start, end, toLocal);
      out.push({ person_id: pid, start, end, earned, target: cfg.points, amount: cfg.amount, account: cfg.account,
        paid: earned >= cfg.points && cfg.amount > 0, key: `pocket:${pid}:${start}` });
      start = end;
    }
  }
  return out;
}

export function pocketApply(data: ChoresData, results: PocketResult[]): void {
  for (const r of results) {
    const cfg = data.pocket[r.person_id];
    if (cfg) cfg.settled = r.end;
    data.pocket_history.push({ person_id: r.person_id, start: r.start, end: r.end, earned: r.earned, target: r.target, amount: r.amount, paid: r.paid, account: r.account });
  }
  data.pocket_history.splice(0, Math.max(0, data.pocket_history.length - 80));
}

/** For each person with pocket money on: this week's or month's points so far. */
export function pocketProgress(data: ChoresData, today: Day, toLocal: (iso: string) => Day = localDayOf): Record<string, any> {
  const out: Record<string, any> = {};
  for (const [pid, cfg] of Object.entries(data.pocket ?? {})) {
    const start = periodStart(cfg.period, today);
    const end = nextPeriodStart(cfg.period, today);
    out[pid] = { ...cfg, start, end, earned: earnedIn(data, pid, start, end, toLocal), starts_next: Boolean(cfg.enabled && cfg.since && firstPeriod(cfg) > start) };
  }
  return out;
}

export function adjustPoints(data: ChoresData, personId: string, points: number, reason: string, now: string): void {
  if (points === 0 || Math.abs(points) > 100000) throw new ChoreError('Enter a number of points');
  award(data, `adjust:${newId()}`, personId, points, cut(String(reason), 60) || 'Adjustment', now, 'adjust');
}

// ---- reminders and housekeeping --------------------------------------------------------------------------------------
/** Chores whose due time has just passed today and are not done yet (each is returned once). `now` is the phone's local time. */
// ---- seasonal suggestions ---------------------------------------------------------------------------------------------
const SUGGESTION_RE = /^[a-z0-9-]{1,40}$/;

/** What this family did with the seasonal suggestions (on unless switched off). */
export const seasonalState = (data: ChoresData): Seasonal => ({ enabled: data.seasonal?.enabled ?? true, handled: { ...(data.seasonal?.handled ?? {}) } });

/**
 * Remember that a suggestion was added or skipped (`how` null forgets it), or switch suggestions on or off. `on` is the date a
 * chore was added for, so a job planned months ahead is not suggested again when its time comes.
 */
export function setSeasonal(data: ChoresData, today: Day, change: { itemId?: string; how?: string | null; on?: Day | null; enabled?: boolean }): Seasonal {
  const state = seasonalState(data);
  if (change.enabled !== undefined) state.enabled = Boolean(change.enabled);
  if (change.itemId !== undefined) {
    if (!SUGGESTION_RE.test(change.itemId)) throw new ChoreError('Not a suggestion');
    if (change.how === null || change.how === undefined) delete state.handled[change.itemId];
    else if (change.how === 'added' || change.how === 'skipped') state.handled[change.itemId] = { how: change.how, on: change.on ? parseDate(change.on) : today };
    else throw new ChoreError('A suggestion is added or skipped');
  }
  data.seasonal = state;
  return state;
}

export function dueReminders(data: ChoresData, now: Date, windowMinutes = 15): Chore[] {
  const out: Chore[] = [];
  const p = (n: number) => String(n).padStart(2, '0');
  const today = `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
  for (const chore of data.chores) {
    if (!chore.remind || !chore.due_time || !occursOn(chore, today)) continue;
    const key = keyOf(chore.id, today);               // reminded: each day of a weekend job, until it is done
    const inst = data.instances[jobKey(chore, today)];
    if (data.reminded[key] || (inst && (inst.status === 'done' || inst.status === 'approved'))) continue;
    const [h, m] = chore.due_time.split(':').map(Number);
    const due = new Date(now); due.setHours(h, m, 0, 0);
    if (due <= now && now.getTime() < due.getTime() + windowMinutes * 60_000) out.push(chore);
  }
  return out;
}

export const markReminded = (data: ChoresData, chore: Chore, day: Day): void => { data.reminded[keyOf(chore.id, day)] = true; };

export function prune(data: ChoresData, today: Day, keepDays = 120): void {
  data.redemptions.splice(0, Math.max(0, data.redemptions.length - 200));
  const cutoff = addDays(today, -keepDays);
  for (const bucket of ['instances', 'gens', 'reminded'] as const) {
    const b = data[bucket] as Record<string, unknown>;
    for (const k of Object.keys(b)) if (k.split(':')[1] < cutoff) delete b[k];
  }
  for (const k of Object.keys(data.runs)) if (k.split(':')[1] < cutoff) delete data.runs[k];
}
