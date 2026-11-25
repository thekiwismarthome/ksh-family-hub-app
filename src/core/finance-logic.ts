// The Finance rules: a port of the Home Assistant integration's family_finance/logic.py, so both give the same answers and
// the app can keep (and later sync) the very same document. Every child has two accounts, Cash and Bank. Money is whole
// cents. The balance of an account is the sum of its transactions, so what they have and what it was spent on always agree.
// tests/finance-golden.test.ts replays a scenario recorded from the Python original and demands identical results.
import { newId } from './chores-logic.ts';

export const ACCOUNTS = ['cash', 'bank'] as const;
export const KINDS = ['deposit', 'pocket', 'spend', 'transfer'] as const;
const MAX_AMOUNT = 10_000_000;

export type Account = (typeof ACCOUNTS)[number];
export type Kind = (typeof KINDS)[number];
export type Transaction = {
  id: string; group: string; person_id: string; account: Account; amount: number; kind: Kind;
  note: string; emoji: string; at: string; by: string; key: string | null; void: boolean;
};
export type FinanceData = { transactions: Transaction[] };
export type Balance = { cash: number; bank: number };

export type FinanceErrorCode = 'invalid_format' | 'not_found';
export class FinanceError extends Error {
  code: FinanceErrorCode;
  constructor(message: string, code: FinanceErrorCode = 'invalid_format') { super(message); this.code = code; }
}

export const emptyFinance = (): FinanceData => ({ transactions: [] });

const cut = (s: string, n: number): string => Array.from(s).slice(0, n).join('');
const str = (v: unknown): string => (v === undefined || v === null ? 'None' : String(v));

/** Python's int(): whole numbers (or numeric text of whole numbers) only. */
function cents(value: unknown): number {
  let n: number;
  if (typeof value === 'number') n = Math.trunc(value);
  else if (typeof value === 'string' && /^\s*[+-]?\d+\s*$/.test(value)) n = parseInt(value, 10);
  else n = NaN;
  if (!Number.isFinite(n)) throw new FinanceError('Enter an amount');
  if (n < 0 || n > MAX_AMOUNT) throw new FinanceError('That amount is not allowed');
  return n;
}

/** {person: {cash, bank}} from every transaction that has not been voided. */
export function balances(data: FinanceData): Record<string, Balance> {
  const out: Record<string, Balance> = {};
  for (const t of data.transactions) {
    if (t.void) continue;
    (out[t.person_id] ??= { cash: 0, bank: 0 })[t.account] += t.amount;
  }
  return out;
}

export const balanceOf = (data: FinanceData, personId: string): Balance => balances(data)[personId] ?? { cash: 0, bank: 0 };

const capitalise = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

function add(data: FinanceData, group: string, personId: string, account: Account, amount: number, kind: Kind, note: string, emoji: string, now: string, by: string, key: string | null = null): Transaction {
  const tx: Transaction = { id: newId(), group, person_id: personId, account, amount, kind, note, emoji, at: now, by, key, void: false };
  data.transactions.push(tx);
  return tx;
}

/** Money in. A `key` pays once: the same key again changes nothing (returns null). */
export function deposit(data: FinanceData, personId: string, account: string, amount: unknown, note: unknown, now: string, by: string, kind: Kind = 'deposit', key: string | null = null, emoji = ''): Transaction | null {
  if (!(ACCOUNTS as readonly string[]).includes(account)) throw new FinanceError('Choose Cash or Bank');
  const c = cents(amount);
  if (c === 0) throw new FinanceError('Enter an amount');
  if (key && data.transactions.some(t => t.key === key)) return null;
  const text = cut(str(note).trim(), 80) || (kind === 'pocket' ? 'Pocket money' : 'Money in');
  return add(data, newId(), personId, account as Account, c, kind, text, emoji || (kind === 'pocket' ? '💰' : '➕'), now, by, key);
}

/** Money out of Cash, Bank, or some of each. Neither account may go below zero. */
export function spend(data: FinanceData, personId: string, parts: Partial<Record<Account, unknown>>, note: unknown, now: string, by: string, emoji = '🛍️'): Transaction[] {
  const text = cut(str(note).trim(), 80);
  if (!text) throw new FinanceError('Say what it was spent on');
  const want = { cash: cents(parts.cash ?? 0), bank: cents(parts.bank ?? 0) };
  if (want.cash + want.bank === 0) throw new FinanceError('Enter how much was spent');
  const have = balanceOf(data, personId);
  for (const a of ACCOUNTS) if (want[a] > have[a]) throw new FinanceError(`Not enough in ${capitalise(a)} (${(have[a] / 100).toFixed(2)} available)`);
  const group = newId();
  return ACCOUNTS.filter(a => want[a]).map(a => add(data, group, personId, a, -want[a], 'spend', text, emoji || '🛍️', now, by));
}

export function transfer(data: FinanceData, personId: string, src: string, dst: string, amount: unknown, now: string, by: string): Transaction[] {
  const ok = (a: string) => (ACCOUNTS as readonly string[]).includes(a);
  if (!ok(src) || !ok(dst) || src === dst) throw new FinanceError('Move money between Cash and Bank');
  const c = cents(amount);
  if (c === 0) throw new FinanceError('Enter an amount');
  if (balanceOf(data, personId)[src as Account] < c) throw new FinanceError(`Not enough in ${capitalise(src)}`);
  const group = newId();
  const note = `${capitalise(src)} to ${capitalise(dst)}`;
  return [add(data, group, personId, src as Account, -c, 'transfer', note, '🔁', now, by), add(data, group, personId, dst as Account, c, 'transfer', note, '🔁', now, by)];
}

/** Cancel a transaction (and the rest of the same purchase or transfer). Refused if it would leave an account below zero. */
export function voidTransaction(data: FinanceData, txId: string): number {
  const tx = data.transactions.find(t => t.id === txId);
  if (!tx || tx.void) throw new FinanceError('That entry is not there any more', 'not_found');
  const group = data.transactions.filter(t => t.group === tx.group && !t.void);
  for (const t of group) t.void = true;
  const have = balanceOf(data, tx.person_id);
  if (Object.values(have).some(v => v < 0)) {
    for (const t of group) t.void = false;
    throw new FinanceError('Cancelling that would leave an account below zero');
  }
  return group.length;
}

/** Newest first. `personIds` null means everyone's. */
export function visible(data: FinanceData, personIds: Set<string> | null, limit = 300): Transaction[] {
  const rows = data.transactions.filter(t => !personIds || personIds.has(t.person_id));
  return rows.slice(-limit).reverse();
}

export function prune(data: FinanceData, keep = 5000): void {
  if (data.transactions.length > keep) data.transactions.splice(0, data.transactions.length - keep);
}

// ---- amounts as people type and read them ----

/** "4.50", "4,5", "$4" or "12" to whole cents; null when it is not an amount (letters are refused, not ignored). */
export function toCents(text: string): number | null {
  const t = text.trim().replace(/^[$€£]\s*/, '').replace(',', '.');
  if (!t || !/^\d*\.?\d{0,2}$/.test(t) || t === '.') return null;
  return Math.round(parseFloat(t) * 100);
}

/** 450 → "4.50". */
export const centsText = (c: number): string => (c / 100).toFixed(2);
