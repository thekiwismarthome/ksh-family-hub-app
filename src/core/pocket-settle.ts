// Pays pocket money: for every finished week or month that is not settled yet, puts the money in the child's account (when
// they earned enough points) and marks the period settled. Safe to run as often as you like, and safe if the phone stops
// half way: each payment has a key, so the same period is never paid twice.
import { MONTHS } from './calendar-view.ts';
import { addDays, parts, type Day } from './dates.ts';
import { pocketApply, pocketDue } from './chores-logic.ts';
import type { ChoresStore } from './chores-store.ts';
import { deposit } from './finance-logic.ts';
import type { FinanceStore } from './finance-store.ts';

const label = (day: Day): string => `${String(parts(day).day).padStart(2, '0')} ${MONTHS[parts(day).month - 1].slice(0, 3)}`;

let running: Promise<number> = Promise.resolve(0);

/** Returns how many payments were made. Runs one at a time. */
export function settlePocketMoney(chores: ChoresStore, finance: FinanceStore, today: Day, now: string): Promise<number> {
  const run = async (): Promise<number> => {
    const results = pocketDue(chores.data, today);
    if (!results.length) return 0;
    const paying = results.filter(r => r.paid);
    let paid = 0;
    if (paying.length) {
      await finance.mutate(d => {
        for (const r of paying) {
          const note = `Pocket money (${label(r.start)} – ${label(addDays(r.end, -1))})`;
          if (deposit(d, r.person_id, r.account, r.amount, note, now, 'system', 'pocket', r.key)) paid++;
        }
      });
    }
    await chores.mutate(d => pocketApply(d, results));
    return paid;
  };
  running = running.then(run, run);
  return running;
}
