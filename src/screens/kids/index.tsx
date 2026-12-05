import { useMemo, useState } from 'react';
import { Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PinPad } from '@/components/pin-pad';
import { Avatar, Button, column, Sheet } from '@/components/ui';
import * as L from '@/core/chores-logic';
import { choreIsFor, dayView, routineCards, type RoutineCard } from '@/core/chores-view';
import { displayName, type Person } from '@/core/people';
import { useApp } from '@/data/app-context';
import { useActions } from '@/screens/chores/actions';
import { Text } from '@/components/text';

export const KIDS_STYLES = {
  galaxy: { label: 'Galaxy', bg: '#120b2e', card: '#241a57', tile: '#2f2270', accent: '#ffcf33', ink: '#1a1033', text: '#ffffff', muted: '#b9a9ff', deco: ['✨', '🪐', '⭐', '🚀'] },
  candy: { label: 'Candy', bg: '#ffe3f1', card: '#ffffff', tile: '#fff0f7', accent: '#ff4fa3', ink: '#ffffff', text: '#4a1030', muted: '#b25b86', deco: ['🍭', '🍬', '🍩', '🧁'] },
  ocean: { label: 'Ocean', bg: '#06304a', card: '#0b4a6e', tile: '#10608a', accent: '#35e0c9', ink: '#04202f', text: '#ffffff', muted: '#9fd8ec', deco: ['🐠', '🐙', '🐳', '🫧'] },
  jungle: { label: 'Jungle', bg: '#0f3b1f', card: '#1a5a2f', tile: '#23703c', accent: '#ffb53d', ink: '#2a1a00', text: '#ffffff', muted: '#a9dcb4', deco: ['🦁', '🌴', '🦜', '🐒'] },
} as const;
export type KidsStyle = keyof typeof KIDS_STYLES;
export const isKidsStyle = (s: string | null | undefined): s is KidsStyle => !!s && s in KIDS_STYLES;

type Tab = 'chores' | 'routines' | 'points';

/** A big, bright screen for one child: their chores, routines and points. Meant for a bedside or wall tablet. */
export function KidsView({ child, style, onExit, locked }: { child: Person; style: KidsStyle; onExit(): void; locked: boolean }) {
  const k = KIDS_STYLES[style];
  const insets = useSafeAreaInsets();
  const { choresData: d, people, today, repo, unlockKids } = useApp();
  const as = useMemo<L.Actor>(() => ({ id: child.id, role: child.role }), [child.id, child.role]);
  const { complete, step, act } = useActions(as);
  const [tab, setTab] = useState<Tab>('chores');
  const [run, setRun] = useState<RoutineCard | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [pinOk, setPinOk] = useState(!child.hasPin);
  const [pinError, setPinError] = useState<string | null>(null);
  const [exitError, setExitError] = useState<string | null>(null);

  const bal = L.balances(d)[child.id] ?? 0;
  const free = L.freePoints(d, child.id);
  const view = dayView(d, today, today, child.id, as);
  const todo = [...view.overdue, ...view.todo], waiting = view.waiting, done = view.done;
  const cards = routineCards(d, people, today, child.id);
  const total = todo.length + waiting.length + done.length;

  if (!pinOk) {
    return (
      <ScrollView style={{ flex: 1, backgroundColor: k.bg }} contentContainerStyle={{ flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: 16, paddingTop: insets.top + 12, paddingBottom: insets.bottom + 12 }}>
        <Avatar person={child} size={96} />
        <Text style={{ color: k.text, fontSize: 28, fontWeight: '900' }}>Hi {displayName(child)}!</Text>
        <Text style={{ color: k.muted, fontSize: 16 }}>Type your secret number</Text>
        <ThemeScope k={k}>
          <PinPad big error={pinError} onSubmit={async pin => { try { if (await repo.checkPin(child.id, pin)) setPinOk(true); else setPinError('Try again'); } catch { setPinError('Wait a minute'); } }} />
        </ThemeScope>
        {!locked ? <Button kind="quiet" label="Back" onPress={onExit} /> : null}
      </ScrollView>
    );
  }

  const tile = (key: string, emoji: string, name: string, sub: string, state: 'todo' | 'waiting' | 'done', onPress?: () => void) => (
    <Pressable key={key} accessibilityRole="button" accessibilityLabel={`${name}. ${sub}`} disabled={!onPress} onPress={onPress}
      style={({ pressed }) => ({ width: '48%', minHeight: 150, borderRadius: 26, padding: 14, backgroundColor: state === 'done' ? k.card : k.tile, borderWidth: 3, borderColor: state === 'done' ? k.accent : 'transparent', alignItems: 'center', justifyContent: 'center', gap: 6, opacity: state === 'done' ? 0.65 : pressed ? 0.8 : 1 })}>
      <Text style={{ fontSize: 52 }}>{emoji}</Text>
      <Text numberOfLines={2} style={{ color: k.text, fontSize: 18, fontWeight: '900', textAlign: 'center' }}>{name}</Text>
      <Text style={{ color: state === 'done' ? k.accent : k.muted, fontSize: 14, fontWeight: '800' }}>{state === 'done' ? '✓ Done!' : state === 'waiting' ? '⏳ Waiting' : sub}</Text>
    </Pressable>
  );

  return (
    <View style={{ flex: 1, backgroundColor: k.bg, paddingTop: insets.top, paddingBottom: insets.bottom, paddingLeft: insets.left, paddingRight: insets.right }}>
      <View style={[column, { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16 }]}>
        <Avatar person={child} size={64} />
        <View style={{ flex: 1 }}>
          <Text style={{ color: k.text, fontSize: 28, fontWeight: '900' }} numberOfLines={1}>{displayName(child)}</Text>
          <Text style={{ color: k.muted, fontSize: 15, fontWeight: '700' }}>{total ? `${done.length + waiting.length} of ${total} chores` : 'No chores today'}</Text>
        </View>
        <View accessibilityLabel={`${bal} points`} style={{ backgroundColor: k.accent, borderRadius: 24, paddingVertical: 8, paddingHorizontal: 16, alignItems: 'center' }}>
          <Text style={{ color: k.ink, fontSize: 28, fontWeight: '900' }}>⭐ {bal}</Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={locked ? 'Grown-ups: leave the kids screen' : 'Back'} onPress={() => (locked ? setLeaving(true) : onExit())} hitSlop={10}
          style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: k.card, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: k.muted, fontSize: 20 }}>{locked ? '🔒' : '✕'}</Text>
        </Pressable>
      </View>

      <View accessibilityRole="tablist" style={[column, { flexDirection: 'row', gap: 8, paddingHorizontal: 16 }]}>
        {([['chores', '✅ Chores'], ['routines', '🌞 Routines'], ['points', '🎁 Points']] as const).map(([id, label]) => (
          <Pressable key={id} accessibilityRole="tab" accessibilityState={{ selected: tab === id }} onPress={() => setTab(id)}
            style={{ flex: 1, paddingVertical: 14, borderRadius: 20, alignItems: 'center', backgroundColor: tab === id ? k.accent : k.card }}>
            <Text style={{ color: tab === id ? k.ink : k.text, fontSize: 16, fontWeight: '900' }}>{label}</Text>
          </Pressable>
        ))}
      </View>

      <ScrollView contentContainerStyle={[column, { padding: 16, gap: 12, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' }]}>
        {tab === 'chores' ? (
          <>
            {todo.map(r => tile(`${r.chore.id}:${r.item.date}`, r.chore.emoji, r.chore.name, r.chore.points ? `⭐ ${r.chore.points}` : 'Tap when done', 'todo', () => complete(r.chore.id, r.item.date)))}
            {waiting.map(r => tile(`${r.chore.id}:w`, r.chore.emoji, r.chore.name, '', 'waiting'))}
            {done.map(r => tile(`${r.chore.id}:d`, r.chore.emoji, r.chore.name, '', 'done'))}
            {!total && !todo.length ? <Text style={{ color: k.text, fontSize: 22, fontWeight: '800', width: '100%', textAlign: 'center', marginTop: 40 }}>{k.deco[0]} Nothing to do today! {k.deco[1]}</Text> : null}
            {total > 0 && !todo.length ? <Text style={{ color: k.accent, fontSize: 22, fontWeight: '900', width: '100%', textAlign: 'center' }}>{k.deco[2]} All done! Well done! {k.deco[3]}</Text> : null}
          </>
        ) : null}

        {tab === 'routines' ? (
          <>
            {cards.map(c => (
              <Pressable key={c.routine.id} accessibilityRole="button" accessibilityLabel={`${c.routine.name}, ${c.doneCount} of ${c.steps.length} done`} onPress={() => setRun(c)}
                style={{ width: '100%', borderRadius: 26, padding: 18, backgroundColor: k.tile, borderWidth: 3, borderColor: c.completed ? k.accent : 'transparent', gap: 10 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                  <Text style={{ fontSize: 44 }}>{c.routine.emoji}</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: k.text, fontSize: 22, fontWeight: '900' }}>{c.routine.name}</Text>
                    <Text style={{ color: k.muted, fontWeight: '700' }}>{c.completed ? '✓ All done!' : `${c.doneCount} of ${c.steps.length} · ⭐ ${c.routine.points}`}</Text>
                  </View>
                </View>
                <View style={{ height: 12, borderRadius: 6, backgroundColor: k.card, overflow: 'hidden' }}><View style={{ width: `${(c.doneCount / c.steps.length) * 100}%`, height: '100%', backgroundColor: k.accent }} /></View>
              </Pressable>
            ))}
            {!cards.length ? <Text style={{ color: k.text, fontSize: 20, fontWeight: '800', width: '100%', textAlign: 'center', marginTop: 40 }}>No routines today {k.deco[0]}</Text> : null}
          </>
        ) : null}

        {tab === 'points' ? (
          <>
            <View style={{ width: '100%', alignItems: 'center', padding: 10 }}>
              <Text style={{ color: k.accent, fontSize: 72, fontWeight: '900' }}>⭐ {bal}</Text>
              {free !== bal ? <Text style={{ color: k.muted, fontSize: 16, fontWeight: '700' }}>{free} free to spend</Text> : null}
            </View>
            {d.rewards.filter(r => r.active).map(r => {
              const can = free >= r.cost;
              return (
                <Pressable key={r.id} accessibilityRole="button" accessibilityLabel={`${r.name}, ${r.cost} points`} disabled={!can}
                  onPress={() => act((data, a, now) => L.requestReward(data, r.id, a, now))}
                  style={{ width: '48%', borderRadius: 26, padding: 14, backgroundColor: k.tile, alignItems: 'center', gap: 6, opacity: can ? 1 : 0.5 }}>
                  <Text style={{ fontSize: 48 }}>{r.emoji}</Text>
                  <Text numberOfLines={2} style={{ color: k.text, fontSize: 17, fontWeight: '900', textAlign: 'center' }}>{r.name}</Text>
                  <Text style={{ color: can ? k.accent : k.muted, fontWeight: '900' }}>⭐ {r.cost}</Text>
                </Pressable>
              );
            })}
            {d.redemptions.filter(r => r.status === 'requested' && r.person_id === child.id).map(r => (
              <Text key={r.id} style={{ width: '100%', color: k.muted, fontSize: 16, fontWeight: '700', textAlign: 'center' }}>⏳ Waiting for a grown-up: {r.emoji} {r.name}</Text>
            ))}
            {!d.rewards.length ? <Text style={{ color: k.muted, width: '100%', textAlign: 'center', fontSize: 16 }}>No rewards yet. Ask a grown-up!</Text> : null}
          </>
        ) : null}
      </ScrollView>

      {run ? <RunOverlay k={k} card={cards.find(c => c.routine.id === run.routine.id) ?? run} onClose={() => setRun(null)}
        onStep={(stepId, done) => step(run.routine.id, today, stepId, done, null)} /> : null}

      <Sheet visible={leaving} onClose={() => { setLeaving(false); setExitError(null); }} title="Grown-ups only">
        {people.some(p => p.role === 'adult' && p.hasPin) ? (
          <View style={{ alignItems: 'center' }}>
            <Text style={{ marginBottom: 8, opacity: 0.7 }}>Type a grown-up's PIN to leave the kids' screen.</Text>
            <PinPad error={exitError} onSubmit={async pin => { const r = await unlockKids(pin); if (r.ok) { setLeaving(false); onExit(); } else setExitError(r.error); }} />
          </View>
        ) : (
          <Button label="Leave the kids' screen" onPress={async () => { const r = await unlockKids(); if (r.ok) { setLeaving(false); onExit(); } }} />
        )}
      </Sheet>
    </View>
  );
}

/** One step at a time, as big as possible. */
function RunOverlay({ k, card, onClose, onStep }: { k: (typeof KIDS_STYLES)[KidsStyle]; card: RoutineCard; onClose(): void; onStep(stepId: string, done: boolean): void }) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const big = Math.min(140, height * 0.18);
  const next = card.steps.find(s => !card.doneIds.includes(s.id));
  return (
    <View style={{ position: 'absolute', inset: 0, backgroundColor: k.bg, paddingTop: insets.top + 12, paddingBottom: insets.bottom + 16, padding: 20, paddingHorizontal: Math.max(20, (width - 840) / 2), alignItems: 'center', gap: 16 } as never}>
      <View style={{ flexDirection: 'row', alignSelf: 'stretch', alignItems: 'center' }}>
        <Text style={{ flex: 1, color: k.text, fontSize: 24, fontWeight: '900' }}>{card.routine.emoji} {card.routine.name}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} hitSlop={10} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: k.card, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: k.text, fontSize: 20 }}>✕</Text>
        </Pressable>
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {card.steps.map(s => <View key={s.id} style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: card.doneIds.includes(s.id) ? k.accent : k.card }} />)}
      </View>
      {next ? (
        <>
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 }}>
            <Text style={{ fontSize: big }}>{next.emoji || '⭐'}</Text>
            <Text style={{ color: k.text, fontSize: 34, fontWeight: '900', textAlign: 'center' }}>{next.text}</Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={`Done: ${next.text}`} onPress={() => onStep(next.id, true)}
            style={{ alignSelf: 'stretch', paddingVertical: 26, borderRadius: 32, backgroundColor: k.accent, alignItems: 'center' }}>
            <Text style={{ color: k.ink, fontSize: 30, fontWeight: '900' }}>Done! ✓</Text>
          </Pressable>
        </>
      ) : (
        <>
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 }}>
            <Text style={{ fontSize: big }}>🎉</Text>
            <Text style={{ color: k.accent, fontSize: 36, fontWeight: '900', textAlign: 'center' }}>All done!</Text>
            <Text style={{ color: k.muted, fontSize: 18, fontWeight: '700' }}>⭐ {card.routine.points} points</Text>
          </View>
          <Button label="Back" onPress={onClose} style={{ alignSelf: 'stretch' }} />
        </>
      )}
    </View>
  );
}

// the PIN pad draws with the app theme; on the kids' screen it should use the kids' colours, so give it a plain backdrop
function ThemeScope({ k, children }: { k: (typeof KIDS_STYLES)[KidsStyle]; children: React.ReactNode }) {
  return <View style={{ backgroundColor: k.card, borderRadius: 28, padding: 20 }}>{children}</View>;
}

export { choreIsFor };
