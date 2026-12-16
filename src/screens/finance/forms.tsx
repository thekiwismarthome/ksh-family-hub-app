import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { EmojiPicker } from '@/components/emoji-picker';
import { Actions, Chips, Group, Hint, HubChip, Input, Seg } from '@/components/hub-form';
import { Sheet } from '@/components/ui';
import { balances, centsText, toCents, type Account } from '@/core/finance-logic';
import { money } from '@/core/money';
import { displayName } from '@/core/people';
import { useApp } from '@/data/app-context';
import { useFinanceActions } from './actions';

export type Mode = 'in' | 'spend' | 'move';
export type Target = { mode: Mode; personId: string } | null;

const TITLES: Record<Mode, string> = { in: 'Add money', spend: 'Spent', move: 'Move money' };
const SPEND_EMOJIS = ['🛍️', '🧸', '🧱', '🎮', '📚', '🍬', '🎁', '👕', '⚽', '🎧', '🎨', '🍦'];
const ACCOUNTS: readonly (readonly [Account, string])[] = [['cash', '💵 Cash'], ['bank', '🏦 Bank']];
const EXAMPLE = 'Enter an amount like 5 or 5.50';

/** Add money, record a purchase or move money between Cash and Bank for one child. `null` keeps the sheet closed. */
export function MoneySheet({ target, onClose }: { target: Target; onClose(): void }) {
  const { people, financeData } = useApp();
  const { moneyIn, spend, move } = useFinanceActions();
  const [pid, setPid] = useState('');
  const [account, setAccount] = useState<Account>('bank');
  const [amount, setAmount] = useState('');
  const [price, setPrice] = useState('');
  const [cash, setCash] = useState('');
  const [bank, setBank] = useState('');
  const [emoji, setEmoji] = useState('🛍️');
  const [note, setNote] = useState('');
  const [bad, setBad] = useState<string | null>(null);
  useEffect(() => {
    if (!target) return;
    setPid(target.personId); setAccount(target.mode === 'move' ? 'cash' : 'bank');
    setAmount(''); setPrice(''); setCash(''); setBank(''); setEmoji('🛍️'); setNote(''); setBad(null);
  }, [target]);
  if (!target) return null;
  const kids = people.filter(p => p.role === 'child');
  const have = balances(financeData)[pid] ?? { cash: 0, bank: 0 };
  const fromCash = toCents(cash) ?? 0, fromBank = toCents(bank) ?? 0;
  const over = fromCash > have.cash || fromBank > have.bank;

  const split = (how: 'cash' | 'bank' | 'mix') => {
    const total = toCents(price);
    if (!total) return setBad('Enter the price first');
    setBad(null);
    const c = how === 'cash' ? total : how === 'bank' ? 0 : Math.min(have.cash, total); // cash first, the rest from the bank
    setCash(centsText(c)); setBank(centsText(total - c));
  };
  const save = async () => {
    setBad(null);
    let done: unknown = null;
    if (target.mode === 'spend') {
      if ((cash.trim() && toCents(cash) === null) || (bank.trim() && toCents(bank) === null)) return setBad('Check the amounts');
      if (!note.trim()) return setBad('Say what it was spent on');
      if (fromCash + fromBank <= 0) return setBad('Enter how much came out of Cash and Bank');
      done = await spend(pid, fromCash, fromBank, note.trim(), emoji);
    } else {
      const c = toCents(amount);
      if (!c) return setBad(EXAMPLE);
      done = target.mode === 'in' ? await moneyIn(pid, account, c, note) : await move(pid, account, account === 'cash' ? 'bank' : 'cash', c);
    }
    if (done) onClose();
  };

  return (
    <Sheet visible onClose={onClose} title={TITLES[target.mode]} full>
      <Group label={target.mode === 'spend' ? 'Whose money' : 'For'}>
        <Chips>{kids.map(k => <HubChip key={k.id} label={displayName(k)} person={k} on={pid === k.id} onPress={() => setPid(k.id)} />)}</Chips>
      </Group>
      {target.mode === 'in' ? (
        <>
          <Group label="Into"><Seg<Account> options={ACCOUNTS} value={account} onChange={setAccount} /></Group>
          <Input label="Amount" value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="5.00" />
          <Input label="What is it for" note="(optional)" value={note} onChangeText={setNote} placeholder="Birthday money" maxLength={80} autoCapitalize="sentences" />
        </>
      ) : null}
      {target.mode === 'spend' ? (
        <>
          <Input label="What was it spent on" value={note} onChangeText={setNote} placeholder="Lego set" maxLength={80} autoCapitalize="sentences" />
          <EmojiPicker label="Picture" value={emoji} onChange={setEmoji} quick={SPEND_EMOJIS} />
          <Input label="Price" value={price} onChangeText={setPrice} keyboardType="decimal-pad" placeholder="40.00" />
          <Chips>
            <HubChip label="All from Cash" onPress={() => split('cash')} />
            <HubChip label="All from Bank" onPress={() => split('bank')} />
            <HubChip label="Cash first, then Bank" onPress={() => split('mix')} />
          </Chips>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}><Input label="💵 From Cash" note={`has ${money(have.cash)}`} a11y="From Cash" value={cash} onChangeText={setCash} keyboardType="decimal-pad" placeholder="0" /></View>
            <View style={{ flex: 1 }}><Input label="🏦 From Bank" note={`has ${money(have.bank)}`} a11y="From Bank" value={bank} onChangeText={setBank} keyboardType="decimal-pad" placeholder="0" /></View>
          </View>
          <Hint warn={over}>{over ? 'That is more than they have in one of the accounts.'
            : `Comes to ${money(fromCash + fromBank)}. Left afterwards: Cash ${money(have.cash - fromCash)}, Bank ${money(have.bank - fromBank)}.`}</Hint>
        </>
      ) : null}
      {target.mode === 'move' ? (
        <>
          <Group label="Move from"><Seg<Account> options={ACCOUNTS} value={account} onChange={setAccount} /></Group>
          <Hint>{account === 'cash' ? 'Cash' : 'Bank'} has {money(have[account])}. It goes into {account === 'cash' ? 'Bank' : 'Cash'}.</Hint>
          <Input label="Amount" value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="10.00" />
        </>
      ) : null}
      {bad ? <Hint warn>{bad}</Hint> : null}
      <Actions save={target.mode === 'in' ? 'Add' : target.mode === 'move' ? 'Move' : 'Save'} onSave={save} disabled={target.mode === 'spend' && over} />
    </Sheet>
  );
}
