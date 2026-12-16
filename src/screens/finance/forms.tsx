import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Body, Button, Chip, Field, Label, Sheet } from '@/components/ui';
import { toCents, type Account } from '@/core/finance-logic';
import { displayName } from '@/core/people';
import { useApp } from '@/data/app-context';
import { useFinanceActions } from './actions';
import { Text } from '@/components/text';

export type Mode = 'in' | 'spend' | 'move';
export type Target = { mode: Mode; personId: string } | null;

const TITLES: Record<Mode, string> = { in: 'Add money', spend: 'Spent', move: 'Move money' };

/** Add money, record a purchase or move money between Cash and Bank for one child. `null` keeps the sheet closed. */
export function MoneySheet({ target, onClose }: { target: Target; onClose(): void }) {
  const { people, catalog } = useApp();
  const { moneyIn, spend, move } = useFinanceActions();
  const [account, setAccount] = useState<Account>('cash');
  const [amount, setAmount] = useState('');
  const [cash, setCash] = useState('');
  const [bank, setBank] = useState('');
  const [note, setNote] = useState('');
  const [bad, setBad] = useState<string | null>(null);
  const [pid, setPid] = useState('');
  useEffect(() => { if (target) { setPid(target.personId); setAccount(target.mode === 'move' ? 'bank' : 'cash'); setAmount(''); setCash(''); setBank(''); setNote(''); setBad(null); } }, [target]);
  if (!target) return null;
  const kids = people.filter(p => p.role === 'child');
  const who = people.find(p => p.id === pid);
  const cur = catalog.currency ? ` (${catalog.currency})` : '';

  const save = async () => {
    setBad(null);
    let done: unknown = null;
    if (target.mode === 'spend') {
      const c = cash.trim() ? toCents(cash) : 0, b = bank.trim() ? toCents(bank) : 0;
      if (c === null || b === null) return setBad('Type the amounts like 4.50');
      done = await spend(pid, c, b, note);
    } else {
      const c = toCents(amount);
      if (c === null) return setBad('Type the amount like 4.50');
      done = target.mode === 'in' ? await moneyIn(pid, account, c, note) : await move(pid, account, account === 'cash' ? 'bank' : 'cash', c);
    }
    if (done) onClose();
  };

  return (
    <Sheet visible onClose={onClose} title={TITLES[target.mode]}>
      {kids.length > 1 ? (
        <View style={{ gap: 8 }}>
          <Label>{target.mode === 'spend' ? 'Whose money' : 'For'}</Label>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {kids.map(k => <Chip key={k.id} label={displayName(k)} person={k} color={k.color} on={pid === k.id} onPress={() => setPid(k.id)} />)}
          </View>
        </View>
      ) : who ? <Body muted>{displayName(who)}</Body> : null}
      {target.mode === 'in' ? (
        <View style={{ gap: 8 }}>
          <Label>Into</Label>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Chip label="Cash" on={account === 'cash'} onPress={() => setAccount('cash')} />
            <Chip label="Bank" on={account === 'bank'} onPress={() => setAccount('bank')} />
          </View>
        </View>
      ) : null}
      {target.mode === 'move' ? (
        <View style={{ gap: 8 }}>
          <Label>Move</Label>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Chip label="Bank → Cash" on={account === 'bank'} onPress={() => setAccount('bank')} />
            <Chip label="Cash → Bank" on={account === 'cash'} onPress={() => setAccount('cash')} />
          </View>
        </View>
      ) : null}
      {target.mode === 'spend' ? (
        <>
          <Body muted>Take it from Cash, from Bank, or some of each.</Body>
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <View style={{ flex: 1 }}><Field label={`From Cash${cur}`} value={cash} onChangeText={setCash} keyboardType="decimal-pad" placeholder="0.00" /></View>
            <View style={{ flex: 1 }}><Field label={`From Bank${cur}`} value={bank} onChangeText={setBank} keyboardType="decimal-pad" placeholder="0.00" /></View>
          </View>
          <Field label="What was it for?" value={note} onChangeText={setNote} placeholder="Book, sweets, bus fare…" maxLength={80} autoCapitalize="sentences" />
        </>
      ) : (
        <Field label={`Amount${cur}`} value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="0.00" autoFocus />
      )}
      {target.mode === 'in' ? <Field label="Note (optional)" value={note} onChangeText={setNote} placeholder="Birthday, tooth fairy…" maxLength={80} autoCapitalize="sentences" /> : null}
      {bad ? <Text style={{ color: '#e5484d', fontWeight: '700' }}>{bad}</Text> : null}
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Button kind="quiet" label="Cancel" onPress={onClose} style={{ flex: 1 }} />
        <Button label="Save" onPress={save} style={{ flex: 1 }} />
      </View>
    </Sheet>
  );
}
