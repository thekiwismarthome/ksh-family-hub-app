import { Alert } from 'react-native';
import * as F from '@/core/finance-logic';
import { useApp } from '@/data/app-context';

/** Run a money rule against the saved accounts, and say so plainly if it is not allowed. Only adults change the money. */
export function useFinanceActions() {
  const { finance, financeData, person } = useApp();
  const isAdult = person?.role === 'adult';

  async function act<T>(fn: (data: F.FinanceData, now: string, by: string) => T): Promise<T | null> {
    if (!isAdult || !person) { Alert.alert('Only a grown-up can change the money'); return null; }
    try {
      return await finance.mutate(d => fn(d, new Date().toISOString(), person.id));
    } catch (e) {
      Alert.alert('That did not work', e instanceof F.FinanceError ? e.message : 'Something went wrong. Please try again.');
      return null;
    }
  }

  return {
    act, isAdult, data: financeData,
    moneyIn: (personId: string, account: F.Account, cents: number, note: string) => act((d, now, by) => F.deposit(d, personId, account, cents, note, now, by)),
    spend: (personId: string, cash: number, bank: number, note: string, emoji?: string) => act((d, now, by) => F.spend(d, personId, { cash, bank }, note, now, by, emoji)),
    move: (personId: string, from: F.Account, to: F.Account, cents: number) => act((d, now, by) => F.transfer(d, personId, from, to, cents, now, by)),
    cancel: (txId: string) => act(d => F.voidTransaction(d, txId)),
  };
}
