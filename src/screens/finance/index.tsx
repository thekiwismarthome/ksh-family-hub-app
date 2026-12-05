import { useState } from 'react';
import { Alert, ScrollView, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Avatar, Body, Button, Card, Screen, Title } from '@/components/ui';
import { WhoButton, WhoSheet } from '@/components/who-sheet';
import { dayLabel } from '@/core/chores-view';
import { localDayOf } from '@/core/dates';
import { accountRows, history } from '@/core/finance-view';
import { money } from '@/core/money';
import { displayName } from '@/core/people';
import { useApp } from '@/data/app-context';
import { useTheme } from '@/theme/theme';
import { useFinanceActions } from './actions';
import { MoneySheet, type Target } from './forms';
import { Text } from '@/components/text';

export function FinanceScreen() {
  const t = useTheme();
  const router = useRouter();
  const { people, person, financeData, today } = useApp();
  const { isAdult, cancel } = useFinanceActions();
  const [target, setTarget] = useState<Target>(null);
  const [who, setWho] = useState(false);
  const viewer = person ? { id: person.id, role: person.role } : null;
  const rows = accountRows(financeData, people, viewer);
  const entries = history(financeData, viewer, 40);

  const undo = (ids: string[], note: string) => Alert.alert('Cancel this entry?', `"${note}" is taken off the account.`, [
    { text: 'Keep', style: 'cancel' }, { text: 'Cancel it', style: 'destructive', onPress: () => { cancel(ids[0]); } },
  ]);

  return (
    <Screen title="Finance" back={() => router.back()} right={<WhoButton onPress={() => setWho(true)} />}>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 28 }} keyboardShouldPersistTaps="handled">
        {viewer?.role === 'guest' || !viewer ? (
          <Card style={{ gap: 6 }}><Title>Family only</Title><Body muted>Pocket money accounts are for the family. Switch to a family member to see them.</Body></Card>
        ) : !rows.length ? (
          <Card style={{ gap: 6 }}>
            <Title>No accounts yet</Title>
            <Body muted>Every child gets a Cash and a Bank account. Add a child in People & guests.</Body>
            <Button label="Add people" onPress={() => router.push('/people')} />
          </Card>
        ) : rows.map(r => (
          <Card key={r.person.id} style={{ gap: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Avatar person={r.person} size={40} />
              <Text style={{ flex: 1, color: t.text, fontSize: 18, fontWeight: '800' }}>{displayName(r.person)}</Text>
              <Text style={{ color: t.muted, fontSize: 13 }}>Total {money(r.cash + r.bank)}</Text>
            </View>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              {([['Cash', r.cash], ['Bank', r.bank]] as const).map(([label, v]) => (
                <View key={label} style={{ flex: 1, backgroundColor: t.surface2, borderRadius: 16, padding: 14 }}>
                  <Text style={{ color: t.muted, fontSize: 12, fontWeight: '700', textTransform: 'uppercase' }}>{label}</Text>
                  <Text style={{ color: t.text, fontSize: 22, fontWeight: '800' }}>{money(v)}</Text>
                </View>
              ))}
            </View>
            {isAdult ? (
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Button fit label="Add money" onPress={() => setTarget({ mode: 'in', personId: r.person.id })} style={{ flex: 1.4, paddingHorizontal: 8 }} />
                <Button fit kind="quiet" label="Spent" onPress={() => setTarget({ mode: 'spend', personId: r.person.id })} style={{ flex: 1, paddingHorizontal: 8 }} />
                <Button fit kind="quiet" label="Move" onPress={() => setTarget({ mode: 'move', personId: r.person.id })} style={{ flex: 1, paddingHorizontal: 8 }} />
              </View>
            ) : null}
          </Card>
        ))}

        {rows.length ? (
          <Card style={{ gap: 2 }}>
            <Title>Activity</Title>
            {!entries.length ? <Body muted>Nothing yet. Pocket money from chores appears here when a week or month ends.</Body> : null}
            {entries.map(e => {
              const p = people.find(x => x.id === e.person_id);
              const colour = e.void ? t.muted : e.amount > 0 ? '#2FBF71' : e.amount < 0 ? '#F0555B' : t.muted;
              return (
                <View key={e.group} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 }}>
                  <Text style={{ fontSize: 22 }}>{e.emoji}</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: t.text, fontSize: 15, fontWeight: '700', textDecorationLine: e.void ? 'line-through' : 'none' }}>{e.note}</Text>
                    <Text style={{ color: t.muted, fontSize: 12 }}>{[viewer?.role === 'adult' && p ? displayName(p) : null, e.accounts, dayLabel(localDayOf(e.at), today), e.void ? 'cancelled' : null].filter(Boolean).join(' · ')}</Text>
                  </View>
                  <Text style={{ color: colour, fontSize: 16, fontWeight: '800' }}>{e.amount === 0 ? '⇄' : `${e.amount > 0 ? '+' : '−'}${money(Math.abs(e.amount))}`}</Text>
                  {isAdult && !e.void ? <Button kind="quiet" label="Undo" onPress={() => undo(e.ids, e.note)} style={{ paddingVertical: 6, paddingHorizontal: 12 }} /> : null}
                </View>
              );
            })}
          </Card>
        ) : null}
      </ScrollView>
      <MoneySheet target={target} onClose={() => setTarget(null)} />
      <WhoSheet visible={who} onClose={() => setWho(false)} />
    </Screen>
  );
}
