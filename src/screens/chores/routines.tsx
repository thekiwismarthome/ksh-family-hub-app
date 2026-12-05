import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Avatar, Body, Button, Card, Sheet, Title } from '@/components/ui';
import { routineCards, type RoutineCard } from '@/core/chores-view';
import { displayName } from '@/core/people';
import type { Routine } from '@/core/chores-logic';
import { useApp } from '@/data/app-context';
import { useTheme } from '@/theme/theme';
import { RoutineForm } from './forms';
import { useActions } from './actions';
import { AddRoutine } from './templates';
import { Text } from '@/components/text';

export function RoutineCardView({ card, onOpen }: { card: RoutineCard; onOpen(): void }) {
  const t = useTheme();
  const total = card.steps.length;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${card.routine.name} for ${displayName(card.person)}, ${card.doneCount} of ${total} done`} onPress={onOpen}>
      <Card style={{ gap: 10 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Avatar person={card.person} size={40} />
          <View style={{ flex: 1 }}>
            <Text style={{ color: t.text, fontSize: 16, fontWeight: '800' }}>{card.routine.emoji} {card.routine.name}</Text>
            <Text style={{ color: t.muted, fontSize: 12 }}>{displayName(card.person)} · {card.routine.points} pts when finished</Text>
          </View>
          <Text style={{ color: card.completed ? t.accent : t.muted, fontWeight: '800' }}>{card.completed ? '✓ Done' : `${card.doneCount}/${total}`}</Text>
        </View>
        <View style={{ height: 8, borderRadius: 4, backgroundColor: t.surface2, overflow: 'hidden' }}>
          <View style={{ width: `${(card.doneCount / total) * 100}%`, height: '100%', backgroundColor: t.accent }} />
        </View>
      </Card>
    </Pressable>
  );
}

/** The steps of one routine for one person: tick each one. An adult can tick them for a child. */
export function RunSheet({ card, onClose }: { card: RoutineCard | null; onClose(): void }) {
  const t = useTheme();
  const { person, today } = useApp();
  const { step } = useActions();
  if (!card) return null;
  const target = person && person.id !== card.person.id ? { id: card.person.id, role: card.person.role } : null;
  return (
    <Sheet visible onClose={onClose} title={`${card.routine.emoji} ${card.routine.name}`}>
      <Body muted>{displayName(card.person)} · {card.doneCount} of {card.steps.length} done</Body>
      <View style={{ gap: 8 }}>
        {card.steps.map(s => {
          const on = card.doneIds.includes(s.id);
          return (
            <Pressable key={s.id} accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={() => step(card.routine.id, today, s.id, !on, target)}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, borderRadius: 18, backgroundColor: on ? t.surface2 : t.surface, borderWidth: 1, borderColor: on ? t.accent : t.border }}>
              <Text style={{ fontSize: 28 }}>{s.emoji || '•'}</Text>
              <Text style={{ flex: 1, color: t.text, fontSize: 17, fontWeight: '700', textDecorationLine: on ? 'line-through' : 'none', opacity: on ? 0.6 : 1 }}>{s.text}</Text>
              <View style={{ width: 30, height: 30, borderRadius: 15, borderWidth: 2, borderColor: t.accent, backgroundColor: on ? t.accent : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
                {on ? <Text style={{ color: t.accentInk, fontWeight: '800' }}>✓</Text> : null}
              </View>
            </Pressable>
          );
        })}
      </View>
      <Button kind="quiet" label="Close" onPress={onClose} />
    </Sheet>
  );
}

export function RoutinesTab({ filter }: { filter: string | null }) {
  const { choresData, people, person, today } = useApp();
  const [open, setOpen] = useState<{ routineId: string; personId: string } | null>(null);
  const [editing, setEditing] = useState<Routine | null | undefined>(undefined);
  const [adding, setAdding] = useState(false);
  const cards = routineCards(choresData, people, today, filter);
  const openCard = open ? cards.find(c => c.routine.id === open.routineId && c.person.id === open.personId) ?? null : null;
  const isAdult = person?.role === 'adult';
  return (
    <View style={{ gap: 14 }}>
      {cards.map(c => <RoutineCardView key={`${c.routine.id}:${c.person.id}`} card={c} onOpen={() => setOpen({ routineId: c.routine.id, personId: c.person.id })} />)}
      {!cards.length ? (
        <Card style={{ gap: 6 }}>
          <Title>No routines today</Title>
          <Body muted>{choresData.routines.length ? 'Nothing is planned for this person today.' : isAdult ? 'A routine is a list of steps, like getting ready for school. Add one to start.' : 'A grown-up has not added any routines yet.'}</Body>
        </Card>
      ) : null}
      {isAdult ? (
        <View style={{ gap: 8 }}>
          <Button label="Add a routine" onPress={() => setAdding(true)} />
          {choresData.routines.map(r => <Button key={r.id} kind="quiet" label={`Edit ${r.emoji} ${r.name}`} onPress={() => setEditing(r)} />)}
        </View>
      ) : null}
      <RunSheet card={openCard} onClose={() => setOpen(null)} />
      <RoutineForm routine={editing} onClose={() => setEditing(undefined)} />
      <AddRoutine open={adding} onClose={() => setAdding(false)} />
    </View>
  );
}
