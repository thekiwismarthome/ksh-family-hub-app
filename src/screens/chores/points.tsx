// The Points tab, as the hub draws it: everyone's points, what they can be spent on, pocket money and what happened lately.
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import { Avatar } from '@/components/ui';
import { Text } from '@/components/text';
import { addDays } from '@/core/dates';
import { dayLabel } from '@/core/chores-view';
import * as L from '@/core/chores-logic';
import { displayName } from '@/core/people';
import { useApp } from '@/data/app-context';
import { useTheme } from '@/theme/theme';
import { AdjustForm, PocketForm, RewardForm } from './forms';
import { money, useActions } from './actions';
import { StandardRewards } from './templates';
import { Bar, Empty, GOLD, H3, H4, LinkButton, ListCard, Mini, Muted, Pill, Primary, RED, Row } from './hub-bits';

const ROLE = { adult: 'Adult', child: 'Child', guest: 'Guest' } as const;

export function PointsTab() {
  const t = useTheme();
  const { choresData: d, people, person, today } = useApp();
  const { act } = useActions();
  const [reward, setReward] = useState<L.Reward | null | undefined>(undefined);
  const [adjust, setAdjust] = useState<string | null>(null);
  const [pocket, setPocket] = useState<string | null>(null);
  const [standard, setStandard] = useState(false);
  const isAdult = person?.role === 'adult';
  const bal = L.balances(d);
  const ranked = [...people].sort((a, b) => (bal[b.id] ?? 0) - (bal[a.id] ?? 0));
  const nameOf = (id: string) => { const p = people.find(x => x.id === id); return p ? displayName(p) : 'Someone'; };
  const find = (id: string) => people.find(x => x.id === id);
  const free = person ? L.freePoints(d, person.id) : 0;
  const rewards = d.rewards.filter(r => r.active !== false);
  const asked = isAdult ? d.redemptions.filter(r => r.status === 'requested') : [];
  const mine = d.redemptions.filter(r => r.person_id === person?.id).slice(-3).reverse();
  const progress = L.pocketProgress(d, today);
  const kids = people.filter(p => p.role === 'child');
  const history = (id: string | null) => (d.pocket_history ?? []).filter(h => !id || h.person_id === id).slice(-5).reverse();

  const spend = async (r: L.Reward) => {
    const res = await act((data, a, now) => L.requestReward(data, r.id, a, now));
    if (res) Alert.alert(res.status === 'approved' ? 'Enjoy!' : 'Asked', res.status === 'approved' ? `${r.emoji} ${r.name}` : 'A grown-up will say yes or no.');
  };
  const decide = (id: string, yes: boolean) => act((data, a, now) => (yes ? L.approveRedemption(data, id, a, now) : L.declineRedemption(data, id, a, now)));

  const pocketText = (c: { points: number; period: string; amount: number; account?: string }) => `${c.points} ★ a ${c.period === 'week' ? 'week' : 'month'} earns ${money(c.amount)} into ${c.account === 'cash' ? 'Cash' : 'Bank'}`;
  const pocketBar = (c: { points: number; period: string; amount: number; earned: number; starts_next?: boolean }) => {
    const left = Math.max(0, c.points - c.earned);
    return (
      <View style={{ gap: 6 }}>
        <Bar value={c.points ? c.earned / c.points : 0} />
        <Text style={{ color: t.muted, fontSize: 12.5 }}>
          {c.starts_next ? `Starts next ${c.period}.` : left ? `${c.earned} of ${c.points} ★ this ${c.period}. ${left} more to earn ${money(c.amount)}.` : `${c.earned} ★ this ${c.period}: ${money(c.amount)} pocket money is on its way!`}
        </Text>
      </View>
    );
  };
  const pastWeeks = (id: string | null) => {
    const list = history(id);
    if (!list.length) return null;
    return (
      <>
        <H4>Past {id ? 'weeks' : 'weeks and months'}</H4>
        <ListCard>
          {list.map((h, n) => {
            const p = find(h.person_id);
            return (
              <Row key={`${h.person_id}:${h.start}`} small last={n === list.length - 1} lead={p ? <Avatar person={p} size={38} /> : undefined}
                title={`${p ? displayName(p) : 'Someone'}: ${h.earned} of ${h.target} ★`} sub={`${dayLabel(h.start, today)} – ${dayLabel(addDays(h.end, -1), today)}`}
                right={<Pill label={h.paid ? `+${money(h.amount)}` : 'Not this time'} tone={h.paid ? 'ok' : undefined} />} />
            );
          })}
        </ListCard>
      </>
    );
  };

  return (
    <View>
      <H3>Points</H3>
      <ListCard>
        {ranked.map((p, n) => (
          <Row key={p.id} last={n === ranked.length - 1} lead={<Avatar person={p} size={46} />} title={displayName(p)} sub={ROLE[p.role]}
            right={<View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Text style={{ color: GOLD, fontWeight: '800', fontSize: 15.5 }}>{bal[p.id] ?? 0} ★</Text>
              {isAdult ? <Mini round icon="plus-minus-variant" a11y={`Adjust points for ${displayName(p)}`} onPress={() => setAdjust(p.id)} /> : null}
            </View>} />
        ))}
      </ListCard>
      {!ranked.length ? <Muted>Add people to start earning points.</Muted> : null}

      <H3 right={person ? <View style={{ backgroundColor: t.accent, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 1 }}><Text style={{ color: t.accentInk, fontSize: 11, fontWeight: '800' }}>{free} ★ TO SPEND</Text></View> : undefined}>Spend your points</H3>
      {asked.length ? (
        <>
          <ListCard>
            {asked.map((r, n) => (
              <Row key={r.id} last={n === asked.length - 1} emoji={r.emoji} title={r.name} sub={`${nameOf(r.person_id)} · ${r.cost} ★`}
                right={<View style={{ flexDirection: 'row', gap: 8 }}><Mini ok icon="check" label="Yes" onPress={() => { void decide(r.id, true); }} /><Mini round icon="close" a11y="Say no" onPress={() => { void decide(r.id, false); }} /></View>} />
            ))}
          </ListCard>
          <Muted>Waiting for a yes before the points are spent.</Muted>
        </>
      ) : null}

      {rewards.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          {rewards.map(r => {
            const can = !!person && free >= r.cost && person.role !== 'guest';
            return (
              <View key={r.id} style={{ width: '48.5%', alignItems: 'center', gap: 4, paddingTop: 14, paddingBottom: 12, paddingHorizontal: 10, backgroundColor: t.surface, borderWidth: 1, borderColor: t.border, borderRadius: 18, opacity: can ? 1 : 0.8 }}>
                {isAdult ? (
                  <Pressable accessibilityRole="button" accessibilityLabel={`Edit ${r.name}`} onPress={() => setReward(r)} hitSlop={6} style={{ position: 'absolute', top: 6, right: 6, width: 30, height: 30, alignItems: 'center', justifyContent: 'center' }}>
                    <MaterialCommunityIcons name="pencil-outline" size={18} color={t.muted} />
                  </Pressable>
                ) : null}
                <Text style={{ fontSize: 34 }}>{r.emoji}</Text>
                <Text style={{ color: t.text, fontSize: 14, fontWeight: '700', textAlign: 'center' }}>{r.name}</Text>
                <Text style={{ color: GOLD, fontWeight: '800' }}>{r.cost} ★</Text>
                <Mini ok={can} disabled={!can} label={can ? (isAdult ? 'Spend' : 'Ask') : `${r.cost - free} more`} onPress={() => { void spend(r); }} />
              </View>
            );
          })}
        </View>
      ) : (
        <Empty emoji="🎁" text={isAdult ? 'Nothing to spend points on yet.' : 'No rewards yet. Ask a grown-up to add some!'} action={isAdult ? <Primary label="Add the standard rewards" onPress={() => setStandard(true)} /> : undefined} />
      )}
      {isAdult ? (
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <LinkButton icon="gift-outline" label="Standard rewards" onPress={() => setStandard(true)} />
          <LinkButton icon="plus" label="Add a reward" onPress={() => setReward(null)} />
        </View>
      ) : null}

      {mine.length ? (
        <>
          <H4>Your requests</H4>
          <ListCard>
            {mine.map((r, n) => (
              <Row key={r.id} small last={n === mine.length - 1} emoji={r.emoji} title={r.name}
                sub={`${r.cost} ★ · ${{ requested: 'waiting for a yes', approved: 'enjoy!', declined: 'not this time' }[r.status as 'requested' | 'approved' | 'declined']}`}
                right={r.status === 'requested' && person ? <Mini label="Cancel" onPress={() => { void act(data => L.cancelRedemption(data, r.id, { id: person.id, role: person.role })); }} /> : undefined} />
            ))}
          </ListCard>
        </>
      ) : null}

      {isAdult ? (
        <>
          <H3>Pocket money</H3>
          <ListCard>
            {kids.length ? kids.map((p, n) => {
              const c = progress[p.id];
              return (
                <View key={p.id} style={{ borderBottomWidth: n === kids.length - 1 ? 0 : 1, borderBottomColor: t.border }}>
                  <Row last small={false} lead={<Avatar person={p} size={46} />} title={displayName(p)} sub={c?.enabled ? pocketText(c) : 'No pocket money set up'}
                    right={<Mini ok={!c?.enabled} label={c?.enabled ? 'Change' : 'Set up'} onPress={() => setPocket(p.id)} />} />
                  {c?.enabled ? <View style={{ paddingHorizontal: 14, paddingBottom: 12 }}>{pocketBar(c)}</View> : null}
                </View>
              );
            }) : <Muted style={{ marginHorizontal: 16 }}>Add children under People &amp; guests first.</Muted>}
          </ListCard>
          <Muted>When a week or month finishes, a child who earned enough points is paid into their Finance account automatically. Only chores and routines count (not bonuses), and an undone chore takes its points back.</Muted>
          {pastWeeks(null)}
        </>
      ) : person && progress[person.id]?.enabled ? (
        <>
          <H3>Pocket money</H3>
          <ListCard style={{ padding: 14, gap: 8 }}>
            {pocketBar(progress[person.id])}
            <Text style={{ color: t.muted, fontSize: 13.5 }}>{pocketText(progress[person.id])}.</Text>
          </ListCard>
          {pastWeeks(person.id)}
        </>
      ) : null}

      <H3>Recent</H3>
      {d.ledger.length ? (
        <ListCard>
          {L.history(d, 12).map((e, n, all) => {
            const p = find(e.person_id);
            return (
              <Row key={e.id} small last={n === all.length - 1} lead={p ? <Avatar person={p} size={38} /> : undefined} title={e.reason}
                sub={`${p ? displayName(p) : 'Someone'} · ${new Date(e.at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}`}
                right={<Text style={{ color: e.points < 0 ? RED : GOLD, fontWeight: '800' }}>{e.points > 0 ? '+' : ''}{e.points} ★</Text>} />
            );
          })}
        </ListCard>
      ) : <Muted>Points appear here once chores are approved.</Muted>}

      <RewardForm reward={reward} onClose={() => setReward(undefined)} />
      <AdjustForm personId={adjust} onClose={() => setAdjust(null)} />
      <PocketForm personId={pocket} onClose={() => setPocket(null)} />
      <StandardRewards visible={standard} onClose={() => setStandard(false)} />
    </View>
  );
}
