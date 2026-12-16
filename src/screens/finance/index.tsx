// Finance, laid out like the hub's page in Home Assistant: an Overview tab (a card for each child with Cash and Bank, the
// pocket money so far and what happened lately) and a History tab. Phones and tablets use this one screen.
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, View } from 'react-native';
import { DANGER } from '@/components/hub-form';
import { HubTabs, type HubTab } from '@/components/hub-tabs';
import { Text } from '@/components/text';
import { Avatar, Button, Screen, Sheet } from '@/components/ui';
import { pocketProgress } from '@/core/chores-logic';
import { accountRows, history, type Entry } from '@/core/finance-view';
import { money } from '@/core/money';
import { displayName } from '@/core/people';
import { useApp } from '@/data/app-context';
import { useTheme } from '@/theme/theme';
import { Bar, Empty, GOLD, GREEN, H3, Muted, PersonChips, Primary, RED } from '@/screens/chores/hub-bits';
import { useFinanceActions } from './actions';
import { MoneySheet, type Target } from './forms';

type Tab = 'overview' | 'history';
const TABS: HubTab<Tab>[] = [
  { id: 'overview', label: 'Overview', icon: 'piggy-bank-outline' },
  { id: 'history', label: 'History', icon: 'history' },
];
const when = (at: string) => new Date(at).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
const signed = (cents: number) => `${cents < 0 ? '−' : '+'}${money(Math.abs(cents))}`;

export function FinanceScreen() {
  const t = useTheme();
  const router = useRouter();
  const { people, person, financeData, choresData, today } = useApp();
  const { isAdult, cancel } = useFinanceActions();
  const [tab, setTab] = useState<Tab>('overview');
  const [only, setOnly] = useState<string | null>(null);
  const [target, setTarget] = useState<Target>(null);
  const [open, setOpen] = useState<Entry | null>(null);
  const viewer = person ? { id: person.id, role: person.role } : null;
  const rows = accountRows(financeData, people, viewer);
  const entries = history(financeData, viewer, 300);
  const pocket = pocketProgress(choresData, today);
  const kids = people.filter(p => p.role === 'child');
  const firstKid = kids[0]?.id ?? rows[0]?.person.id;
  const ask = (mode: 'in' | 'spend' | 'move', personId?: string) => {
    const who = personId ?? firstKid;
    if (!who) { Alert.alert('Add a child first', 'Go to People & guests.'); return; }
    setTarget({ mode, personId: who });
  };

  const undo = (e: Entry) => Alert.alert(`Undo "${e.note}"?`, 'The money goes back to where it was.', [
    { text: 'Keep', style: 'cancel' }, { text: 'Undo it', style: 'destructive', onPress: () => { void cancel(e.ids[0]).then(() => setOpen(null)); } },
  ]);

  const line = (e: Entry, withWho: boolean) => {
    const p = people.find(x => x.id === e.person_id);
    const parts = financeData.transactions.filter(x => e.ids.includes(x.id));
    const how = e.kind === 'transfer' ? `${e.accounts} · ${money(Math.abs(parts.find(x => x.amount > 0)?.amount ?? 0))}`
      : parts.map(x => `${x.account === 'cash' ? '💵 Cash' : '🏦 Bank'} ${money(x.amount)}`).join(' + ');
    return (
      <Pressable key={e.group} accessibilityRole="button" accessibilityLabel={e.note} onPress={() => setOpen(e)}
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 9, borderRadius: 14, borderWidth: 1, borderColor: t.border, backgroundColor: t.surface2, opacity: e.void ? 0.55 : pressed ? 0.75 : 1 })}>
        <View style={{ width: 36, height: 36, borderRadius: 11, backgroundColor: `${t.accent}2e`, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ fontSize: 22 }}>{e.emoji || '💰'}</Text>
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text numberOfLines={1} style={{ color: t.text, fontSize: 14.5, fontWeight: '700', textDecorationLine: e.void ? 'line-through' : 'none' }}>{e.note}</Text>
          <Text numberOfLines={1} style={{ color: t.muted, fontSize: 12.5 }}>{[withWho && p ? displayName(p) : null, when(e.at), how].filter(Boolean).join(' · ')}</Text>
        </View>
        {e.void ? <Text style={{ color: t.muted, fontWeight: '800', fontSize: 12, borderWidth: 1, borderColor: t.border, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 }}>Undone</Text>
          : e.kind === 'transfer' ? null
          : <Text style={{ color: e.amount < 0 ? RED : GREEN, fontWeight: '800' }}>{signed(e.amount)}</Text>}
      </Pressable>
    );
  };

  const owners = rows.map(r => r.person);
  const shown = isAdult && only ? entries.filter(e => e.person_id === only) : entries;
  const mini = (label: string, onPress: () => void) => (
    <Pressable key={label} accessibilityRole="button" onPress={onPress} style={({ pressed }) => ({ flex: 1, alignItems: 'center', borderWidth: 1, borderColor: t.border, backgroundColor: t.surface2, borderRadius: 999, paddingVertical: 8, opacity: pressed ? 0.7 : 1 })}>
      <Text style={{ color: t.text, fontWeight: '700', fontSize: 13 }}>{label}</Text>
    </Pressable>
  );

  return (
    <Screen title="Finance" max={840}>
      <HubTabs<Tab> tabs={TABS} value={tab} onChange={v => setTab(v as Tab)} />
      <ScrollView key={tab} contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 28, gap: 14 }} keyboardShouldPersistTaps="handled">
        {viewer?.role === 'guest' || !viewer ? (
          <Empty emoji="🐷" text="Pocket money accounts are for the family. Switch to a family member to see them." />
        ) : !rows.length ? (
          <Empty emoji="🐷" text={isAdult ? 'No children to show yet. Add them in People & guests.' : 'There is nothing here for you yet.'}
            action={isAdult ? <Primary label="Add people" onPress={() => router.push('/people')} /> : undefined} />
        ) : tab === 'overview' ? (
          <>
            {isAdult ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 6 }}>
                <Primary label="Add money" icon="plus" onPress={() => ask('in')} />
                <Button kind="quiet" label="Spent" onPress={() => ask('spend')} style={{ paddingVertical: 10 }} />
                <Button kind="quiet" label="Move" onPress={() => ask('move')} style={{ paddingVertical: 10 }} />
              </View>
            ) : null}
            {rows.map(r => {
              const goal = pocket[r.person.id];
              const recent = entries.filter(e => e.person_id === r.person.id).slice(0, 3);
              return (
                <View key={r.person.id} style={{ backgroundColor: t.surface, borderColor: t.border, borderWidth: 1, borderTopWidth: 5, borderTopColor: r.person.color, borderRadius: 24, padding: 14, gap: 10 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                    <Avatar person={r.person} size={52} />
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: t.text, fontSize: 18, fontWeight: '800' }}>{displayName(r.person)}</Text>
                      <Text style={{ color: t.muted, fontSize: 13 }}>{isAdult && r.person.id !== person?.id ? 'Has' : 'You have'}</Text>
                    </View>
                    <Text style={{ color: t.text, fontSize: 28, fontWeight: '800' }}>{money(r.cash + r.bank)}</Text>
                  </View>
                  <View style={{ flexDirection: 'row', gap: 10 }}>
                    {([['💵', 'Cash', r.cash], ['🏦', 'Bank', r.bank]] as const).map(([emoji, label, v]) => (
                      <View key={label} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: t.surface2, borderRadius: 18, padding: 12 }}>
                        <Text style={{ fontSize: 26 }}>{emoji}</Text>
                        <View>
                          <Text style={{ color: t.muted, fontWeight: '700' }}>{label}</Text>
                          <Text style={{ color: t.text, fontSize: 20, fontWeight: '800' }}>{money(v)}</Text>
                        </View>
                      </View>
                    ))}
                  </View>
                  {goal?.enabled ? (
                    <View style={{ gap: 5, marginHorizontal: 2 }}>
                      <Bar value={goal.points ? goal.earned / goal.points : 0} tone={GOLD} />
                      <Text style={{ color: t.muted, fontSize: 12.5 }}>
                        {goal.starts_next ? `Pocket money starts next ${goal.period}` : `Pocket money: ${goal.earned} of ${goal.points} ★ this ${goal.period} → ${money(goal.amount)}`}
                      </Text>
                    </View>
                  ) : null}
                  <H3>Recent</H3>
                  {recent.length ? <View style={{ gap: 6, marginTop: -10 }}>{recent.map(e => line(e, false))}</View> : <Text style={{ color: t.muted, marginTop: -8 }}>Nothing yet.</Text>}
                  {isAdult ? (
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      {mini('+ Money', () => ask('in', r.person.id))}
                      {mini('Spent', () => ask('spend', r.person.id))}
                      {mini('Move', () => ask('move', r.person.id))}
                    </View>
                  ) : null}
                </View>
              );
            })}
          </>
        ) : (
          <>
            <H3>History</H3>
            {isAdult && owners.length > 1 ? <PersonChips people={owners} value={only} onChange={setOnly} /> : null}
            {shown.length ? <View style={{ gap: 6 }}>{shown.map(e => line(e, isAdult && !only))}</View> : <Empty emoji="🧾" text="No money in or out yet." />}
            {!shown.length ? null : <Muted>Pocket money from chores appears here when a week or month ends.</Muted>}
          </>
        )}
      </ScrollView>
      <MoneySheet target={target} onClose={() => setTarget(null)} />
      <Sheet visible={!!open} onClose={() => setOpen(null)} title={open?.note}>
        {open ? (
          <View style={{ gap: 10 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={{ width: 56, height: 56, borderRadius: 18, backgroundColor: `${t.accent}33`, alignItems: 'center', justifyContent: 'center' }}><Text style={{ fontSize: 38 }}>{open.emoji || '💰'}</Text></View>
              <Text style={{ color: t.muted }}>{[people.find(p => p.id === open.person_id) ? displayName(people.find(p => p.id === open.person_id)!) : null, when(open.at)].filter(Boolean).join(' · ')}</Text>
            </View>
            {financeData.transactions.filter(x => open.ids.includes(x.id)).map(x => (
              <View key={x.id} style={{ flexDirection: 'row', justifyContent: 'space-between', padding: 12, backgroundColor: t.surface2, borderRadius: 12 }}>
                <Text style={{ color: t.text }}>{x.account === 'cash' ? '💵 Cash' : '🏦 Bank'}</Text>
                <Text style={{ color: x.amount < 0 ? RED : GREEN, fontWeight: '800' }}>{signed(x.amount)}</Text>
              </View>
            ))}
            {open.by === 'system' ? <View style={{ flexDirection: 'row', justifyContent: 'space-between', padding: 12, backgroundColor: t.surface2, borderRadius: 12 }}><Text style={{ color: t.text }}>Entered by</Text><Text style={{ color: t.text, fontWeight: '700' }}>Pocket money</Text></View>
              : people.find(p => p.id === open.by) ? <View style={{ flexDirection: 'row', justifyContent: 'space-between', padding: 12, backgroundColor: t.surface2, borderRadius: 12 }}><Text style={{ color: t.text }}>Entered by</Text><Text style={{ color: t.text, fontWeight: '700' }}>{displayName(people.find(p => p.id === open.by)!)}</Text></View> : null}
            {open.void ? <Muted>This was undone, so it does not count.</Muted>
              : isAdult ? <Button kind="danger" label="Undo this entry" onPress={() => undo(open)} style={{ borderColor: `${DANGER}80` }} /> : null}
          </View>
        ) : null}
      </Sheet>
    </Screen>
  );
}
