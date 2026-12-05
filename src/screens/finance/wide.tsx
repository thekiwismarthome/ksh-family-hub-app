import { useState } from 'react';
import { Alert, ScrollView, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Avatar, Body, Button, Card, Screen, Segmented, Title } from '@/components/ui';
import { WhoButton, WhoSheet } from '@/components/who-sheet';
import { pocketProgress } from '@/core/chores-logic';
import { dayLabel } from '@/core/chores-view';
import { localDayOf } from '@/core/dates';
import { accountRows, history, type Entry } from '@/core/finance-view';
import { money } from '@/core/money';
import { displayName } from '@/core/people';
import { useApp } from '@/data/app-context';
import { useTheme } from '@/theme/theme';
import { useFinanceActions } from './actions';
import { MoneySheet, type Target } from './forms';
import { Text } from '@/components/text';

type Tab = 'overview' | 'history';

/** The tablet's Finance page: a card for each person with what they have, and the history on its own tab. */
export function WideFinance() {
  const t = useTheme();
  const router = useRouter();
  const { people, person, financeData, choresData, today } = useApp();
  const { isAdult, cancel } = useFinanceActions();
  const [tab, setTab] = useState<Tab>('overview');
  const [target, setTarget] = useState<Target>(null);
  const [who, setWho] = useState(false);
  const viewer = person ? { id: person.id, role: person.role } : null;
  const rows = accountRows(financeData, people, viewer);
  const entries = history(financeData, viewer, 300);
  const pocket = pocketProgress(choresData, today);

  const undo = (ids: string[], note: string) => Alert.alert('Cancel this entry?', `"${note}" is taken off the account.`, [
    { text: 'Keep', style: 'cancel' }, { text: 'Cancel it', style: 'destructive', onPress: () => { cancel(ids[0]); } },
  ]);

  const line = (e: Entry, withName: boolean) => {
    const p = people.find(x => x.id === e.person_id);
    const colour = e.void ? t.muted : e.amount > 0 ? '#2FBF71' : e.amount < 0 ? '#F0555B' : t.muted;
    return (
      <View key={e.group} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, borderRadius: 14, backgroundColor: t.surface2 }}>
        <Text style={{ fontSize: 22 }}>{e.emoji}</Text>
        <View style={{ flex: 1 }}>
          <Text style={{ color: t.text, fontSize: 14.5, fontWeight: '700', textDecorationLine: e.void ? 'line-through' : 'none' }}>{e.note}</Text>
          <Text style={{ color: t.muted, fontSize: 12 }}>{[withName && p ? displayName(p) : null, dayLabel(localDayOf(e.at), today), e.accounts, e.void ? 'cancelled' : null].filter(Boolean).join(' · ')}</Text>
        </View>
        <Text style={{ color: colour, fontSize: 15, fontWeight: '800' }}>{e.amount === 0 ? '⇄' : `${e.amount > 0 ? '+' : '−'}${money(Math.abs(e.amount))}`}</Text>
        {isAdult && !e.void && withName ? <Button kind="quiet" label="Undo" onPress={() => undo(e.ids, e.note)} style={{ paddingVertical: 6, paddingHorizontal: 12 }} /> : null}
      </View>
    );
  };

  return (
    <Screen title="Finance" back={() => router.back()} right={<WhoButton onPress={() => setWho(true)} />}>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 4, gap: 14, paddingBottom: 28 }}>
        {viewer?.role === 'guest' || !viewer ? (
          <Card style={{ gap: 6 }}><Title>Family only</Title><Body muted>Pocket money accounts are for the family. Switch to a family member to see them.</Body></Card>
        ) : !rows.length ? (
          <Card style={{ gap: 6 }}>
            <Title>No accounts yet</Title>
            <Body muted>Every child gets a Cash and a Bank account. Add a child in People & guests.</Body>
            <Button label="Add people" onPress={() => router.push('/people')} />
          </Card>
        ) : (
          <>
            <Segmented<Tab> value={tab} onChange={setTab} options={[{ id: 'overview', label: 'Overview', icon: 'piggy-bank-outline' }, { id: 'history', label: 'History', icon: 'history' }]} />
            {tab === 'overview' ? rows.map(r => {
              const goal = pocket[r.person.id];
              const recent = entries.filter(e => e.person_id === r.person.id).slice(0, 3);
              return (
                <Card key={r.person.id} style={{ gap: 12, borderTopWidth: 5, borderTopColor: r.person.color }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                    <Avatar person={r.person} size={52} />
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: t.text, fontSize: 18, fontWeight: '800' }}>{displayName(r.person)}</Text>
                      <Text style={{ color: t.muted, fontSize: 13 }}>Has</Text>
                    </View>
                    <Text style={{ color: t.text, fontSize: 26, fontWeight: '800' }}>{money(r.cash + r.bank)}</Text>
                  </View>
                  <View style={{ flexDirection: 'row', gap: 10 }}>
                    {([['💵', 'Cash', r.cash], ['🏦', 'Bank', r.bank]] as const).map(([emoji, label, v]) => (
                      <View key={label} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: t.surface2, borderRadius: 16, padding: 14 }}>
                        <Text style={{ fontSize: 26 }}>{emoji}</Text>
                        <View>
                          <Text style={{ color: t.muted, fontSize: 12.5 }}>{label}</Text>
                          <Text style={{ color: t.text, fontSize: 20, fontWeight: '700' }}>{money(v)}</Text>
                        </View>
                      </View>
                    ))}
                  </View>
                  {goal?.enabled ? (
                    <View style={{ gap: 6 }}>
                      <View style={{ height: 6, borderRadius: 3, backgroundColor: t.surface2, overflow: 'hidden' }}>
                        <View style={{ width: `${Math.min(100, goal.points ? (goal.earned / goal.points) * 100 : 0)}%`, height: '100%', backgroundColor: '#E2AC3F' }} />
                      </View>
                      <Text style={{ color: t.muted, fontSize: 12.5 }}>Pocket money: {goal.earned} of {goal.points} ★ this {goal.period} → {money(goal.amount)}{goal.starts_next ? ` (starts next ${goal.period})` : ''}</Text>
                    </View>
                  ) : null}
                  {recent.length ? (
                    <View style={{ gap: 6 }}>
                      <Text style={{ color: t.muted, fontSize: 12, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.5 }}>Recent</Text>
                      {recent.map(e => line(e, false))}
                    </View>
                  ) : null}
                  {isAdult ? (
                    <View style={{ flexDirection: 'row', gap: 10 }}>
                      <Button label="+ Money" onPress={() => setTarget({ mode: 'in', personId: r.person.id })} style={{ flex: 1, paddingVertical: 9 }} />
                      <Button kind="quiet" label="Spent" onPress={() => setTarget({ mode: 'spend', personId: r.person.id })} style={{ flex: 1, paddingVertical: 9 }} />
                      <Button kind="quiet" label="Move" onPress={() => setTarget({ mode: 'move', personId: r.person.id })} style={{ flex: 1, paddingVertical: 9 }} />
                    </View>
                  ) : null}
                </Card>
              );
            }) : (
              <Card style={{ gap: 8 }}>
                {entries.length ? entries.map(e => line(e, true)) : <Body muted>Nothing yet. Pocket money from chores appears here when a week or month ends.</Body>}
              </Card>
            )}
          </>
        )}
      </ScrollView>
      <MoneySheet target={target} onClose={() => setTarget(null)} />
      <WhoSheet visible={who} onClose={() => setWho(false)} />
    </Screen>
  );
}
