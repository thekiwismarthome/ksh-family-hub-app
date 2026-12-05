import { useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import { Avatar, Body, Button, Card, Chip, Label, PersonRow, Title } from '@/components/ui';
import { standings, waitingForAdult } from '@/core/chores-view';
import * as L from '@/core/chores-logic';
import { displayName } from '@/core/people';
import { useApp } from '@/data/app-context';
import { useTheme } from '@/theme/theme';
import { AdjustForm, PocketForm, RewardForm } from './forms';
import { money, useActions } from './actions';
import { StandardRewards } from './templates';
import { Text } from '@/components/text';

export function PointsTab() {
  const t = useTheme();
  const { choresData: d, people, person, today } = useApp();
  const { act, approve, reject } = useActions();
  const [reward, setReward] = useState<L.Reward | null | undefined>(undefined);
  const [adjust, setAdjust] = useState<string | null>(null);
  const [pocket, setPocket] = useState<string | null>(null);
  const [standard, setStandard] = useState(false);
  const isAdult = person?.role === 'adult';
  const stands = standings(d, people);
  const waiting = waitingForAdult(d);
  const nameOf = (id: string) => { const p = people.find(x => x.id === id); return p ? displayName(p) : 'Someone'; };
  const mine = person ? stands.find(s => s.person.id === person.id) : null;
  const progress = L.pocketProgress(d, today);

  const ask = async (r: L.Reward) => {
    const res = await act((data, a, now) => L.requestReward(data, r.id, a, now));
    if (res) Alert.alert(res.status === 'approved' ? 'Enjoy!' : 'Asked', res.status === 'approved' ? `${r.emoji} ${r.name}` : 'A grown-up will say yes or no.');
  };

  return (
    <View style={{ gap: 14 }}>
      {mine && person?.role !== 'guest' ? (
        <Card style={{ alignItems: 'center', gap: 4 }}>
          <Text style={{ color: t.muted, fontWeight: '800', letterSpacing: 0.5, fontSize: 12, textTransform: 'uppercase' }}>{displayName(person!)}'s points</Text>
          <Text style={{ color: t.accent, fontSize: 48, fontWeight: '900' }}>{mine.points}</Text>
          {mine.free !== mine.points ? <Text style={{ color: t.muted }}>{mine.free} free to spend</Text> : null}
        </Card>
      ) : null}

      {isAdult && (waiting.chores.length || waiting.rewards.length) ? (
        <Card style={{ gap: 4 }}>
          <Title>Waiting for you</Title>
          {waiting.chores.map(w => (
            <View key={`${w.chore_id}:${w.date}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 }}>
              <Text style={{ flex: 1, color: t.text, fontWeight: '700' }}>{w.chore!.emoji} {w.chore!.name} <Text style={{ color: t.muted, fontWeight: '400' }}>· {nameOf(w.done_by ?? '')}</Text></Text>
              <Button label="✓" onPress={() => approve(w.chore_id, w.date)} style={{ paddingVertical: 8, paddingHorizontal: 16 }} />
              <Button kind="quiet" label="↩" onPress={() => reject(w.chore_id, w.date)} style={{ paddingVertical: 8, paddingHorizontal: 14 }} />
            </View>
          ))}
          {waiting.rewards.map(r => (
            <View key={r.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 }}>
              <Text style={{ flex: 1, color: t.text, fontWeight: '700' }}>{r.emoji} {r.name} <Text style={{ color: t.muted, fontWeight: '400' }}>· {nameOf(r.person_id)} · {r.cost} pts</Text></Text>
              <Button label="Yes" onPress={() => act((data, a, now) => L.approveRedemption(data, r.id, a, now))} style={{ paddingVertical: 8, paddingHorizontal: 16 }} />
              <Button kind="quiet" label="No" onPress={() => act((data, a, now) => L.declineRedemption(data, r.id, a, now))} style={{ paddingVertical: 8, paddingHorizontal: 14 }} />
            </View>
          ))}
        </Card>
      ) : null}

      <Card style={{ gap: 2 }}>
        <Title>Points</Title>
        {stands.map((s, i) => (
          <PersonRow key={s.person.id} person={s.person}
            right={<View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Text style={{ color: t.text, fontSize: 20, fontWeight: '900' }}>{i === 0 && s.points > 0 ? '🏆 ' : ''}{s.points}</Text>
              {isAdult ? <Chip label="±" onPress={() => setAdjust(s.person.id)} /> : null}
            </View>} />
        ))}
        {!stands.length ? <Body muted>Add people to start earning points.</Body> : null}
      </Card>

      <Card style={{ gap: 8 }}>
        <Title>Rewards</Title>
        {d.rewards.filter(r => r.active || isAdult).map(r => {
          const free = person ? L.freePoints(d, person.id) : 0;
          const can = person && person.role !== 'guest' && free >= r.cost && r.active;
          return (
            <View key={r.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 6 }}>
              <Text style={{ fontSize: 28 }}>{r.emoji}</Text>
              <Pressable style={{ flex: 1 }} disabled={!isAdult} onPress={() => setReward(r)} accessibilityRole={isAdult ? 'button' : undefined} accessibilityLabel={isAdult ? `Edit ${r.name}` : undefined}>
                <Text style={{ color: t.text, fontWeight: '700', fontSize: 16, opacity: r.active ? 1 : 0.5 }}>{r.name}</Text>
                <Text style={{ color: t.muted, fontSize: 12 }}>{r.cost} points{r.active ? '' : ' · switched off'}</Text>
              </Pressable>
              {person?.role !== 'guest' ? <Button label={person?.role === 'adult' ? 'Get' : 'Ask'} disabled={!can} onPress={() => ask(r)} style={{ paddingVertical: 8, paddingHorizontal: 18 }} /> : null}
            </View>
          );
        })}
        {!d.rewards.length ? <Body muted>{isAdult ? 'Add things points can be spent on, like screen time or ice cream.' : 'A grown-up has not added any rewards yet.'}</Body> : null}
        {isAdult ? (
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button kind="quiet" label="Add a reward" onPress={() => setReward(null)} style={{ flex: 1, paddingHorizontal: 8 }} />
            <Button kind="quiet" label="Standard rewards" onPress={() => setStandard(true)} style={{ flex: 1, paddingHorizontal: 8 }} />
          </View>
        ) : null}
        {d.redemptions.filter(r => r.status === 'requested' && r.person_id === person?.id).map(r => (
          <View key={r.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Text style={{ flex: 1, color: t.muted }}>Waiting: {r.emoji} {r.name}</Text>
            <Button kind="quiet" label="Cancel" onPress={() => act(data => L.cancelRedemption(data, r.id, { id: person!.id, role: person!.role }))} style={{ paddingVertical: 6, paddingHorizontal: 14 }} />
          </View>
        ))}
      </Card>

      <Card style={{ gap: 6 }}>
        <Title>Recent</Title>
        {L.history(d, 12).map(e => (
          <View key={e.id} style={{ flexDirection: 'row', gap: 10, paddingVertical: 3 }}>
            <Text style={{ flex: 1, color: t.text }}>{nameOf(e.person_id)} · {e.reason}</Text>
            <Text style={{ color: e.points < 0 ? '#e5484d' : t.accent, fontWeight: '800' }}>{e.points > 0 ? '+' : ''}{e.points}</Text>
          </View>
        ))}
        {!d.ledger.length ? <Body muted>Nothing yet. Points show up here as chores are done.</Body> : null}
      </Card>

      {isAdult ? (
        <Card style={{ gap: 8 }}>
          <Title>Pocket money</Title>
          {people.filter(p => p.role === 'child').map(p => {
            const pr = progress[p.id];
            return (
              <Pressable key={p.id} accessibilityRole="button" accessibilityLabel={`Pocket money for ${displayName(p)}`} onPress={() => setPocket(p.id)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 6 }}>
                <Avatar person={p} size={36} />
                <View style={{ flex: 1 }}>
                  <Text style={{ color: t.text, fontWeight: '700' }}>{displayName(p)}</Text>
                  <Text style={{ color: t.muted, fontSize: 12 }}>
                    {pr?.enabled ? `${money(pr.amount)} each ${pr.period} for ${pr.points} points · ${pr.starts_next ? 'starts next ' + pr.period : `${pr.earned} so far`}` : 'Off'}
                  </Text>
                </View>
                <Text style={{ color: t.muted, fontSize: 20 }}>›</Text>
              </Pressable>
            );
          })}
          {!people.some(p => p.role === 'child') ? <Body muted>Add a child to set up pocket money.</Body> : null}
          <Label>Paid into their account in Finance when the week or month ends.</Label>
        </Card>
      ) : null}

      <RewardForm reward={reward} onClose={() => setReward(undefined)} />
      <AdjustForm personId={adjust} onClose={() => setAdjust(null)} />
      <PocketForm personId={pocket} onClose={() => setPocket(null)} />
      <StandardRewards visible={standard} onClose={() => setStandard(false)} />
    </View>
  );
}
