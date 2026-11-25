// What the Finance screen shows, worked out from the document. No phone code, so it is tested in Node.
import { balances, visible, type Account, type FinanceData, type Kind, type Transaction } from './finance-logic.ts';
import type { Person } from './people.ts';

/** Adults see everyone's money, a child only their own, a guest none. null means everyone's. */
export function scopeFor(viewer: Pick<Person, 'id' | 'role'> | null): Set<string> | null {
  if (!viewer || viewer.role === 'guest') return new Set();
  return viewer.role === 'adult' ? null : new Set([viewer.id]);
}

export type AccountRow = { person: Person; cash: number; bank: number };

/** Children always have accounts; anyone else only once there is money in them. Only the people the viewer may see. */
export function accountRows(data: FinanceData, people: Person[], viewer: Pick<Person, 'id' | 'role'> | null): AccountRow[] {
  const scope = scopeFor(viewer);
  const bal = balances(data);
  return people
    .filter(p => (!scope || scope.has(p.id)) && (p.role === 'child' || !!bal[p.id]))
    .map(p => ({ person: p, cash: bal[p.id]?.cash ?? 0, bank: bal[p.id]?.bank ?? 0 }));
}

export type Entry = {
  group: string; ids: string[]; person_id: string; kind: Kind; emoji: string; note: string; at: string; void: boolean;
  /** Money in is positive, money out negative; a transfer (money moved, not gained) is 0. */
  amount: number;
  /** "Cash", "Bank", or "Cash + Bank" for a purchase paid from both; a transfer reads "Bank → Cash". */
  accounts: string;
  by: string;
};

const name = (a: Account): string => (a === 'cash' ? 'Cash' : 'Bank');

/** Newest first, with the two halves of a purchase paid from both accounts, or of a transfer, shown as one line. */
export function history(data: FinanceData, viewer: Pick<Person, 'id' | 'role'> | null, limit = 40): Entry[] {
  const rows = visible(data, scopeFor(viewer), 300);
  const byGroup = new Map<string, Transaction[]>();
  const order: string[] = [];
  for (const t of rows) {
    if (!byGroup.has(t.group)) { byGroup.set(t.group, []); order.push(t.group); }
    byGroup.get(t.group)!.push(t);
  }
  return order.slice(0, limit).map(g => {
    const txs = byGroup.get(g)!;
    const first = txs[0];
    const out = txs.find(t => t.amount < 0);
    const into = txs.find(t => t.amount > 0);
    const transfer = first.kind === 'transfer' && out && into;
    return {
      group: g, ids: txs.map(t => t.id), person_id: first.person_id, kind: first.kind, emoji: first.emoji, note: first.note, at: first.at,
      void: txs.every(t => t.void), by: first.by,
      amount: transfer ? 0 : txs.reduce((n, t) => n + t.amount, 0),
      accounts: transfer ? `${name(out.account)} → ${name(into.account)}` : [...new Set(txs.map(t => name(t.account)))].sort().join(' + '),
    };
  });
}
