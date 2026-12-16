import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Avatar, Sheet } from '@/components/ui';
import { Text } from '@/components/text';
import { routineCards, type RoutineCard } from '@/core/chores-view';
import { displayName } from '@/core/people';
import type { Routine } from '@/core/chores-logic';
import { useApp } from '@/data/app-context';
import { useTheme } from '@/theme/theme';
import { RoutineForm } from './forms';
import { useActions } from './actions';
import { Bar, EmojiTile, Empty, GREEN, H3, H4, LinkButton, Pill, PersonChips, Primary } from './hub-bits';
import { AddRoutine } from './templates';

/** One routine for one person: a picture, how many steps are left today, and how far along they are. */
export function RoutineCardView({ card, onOpen, onEdit, showWho = true, compact }: { card: RoutineCard; onOpen(): void; onEdit?: () => void; showWho?: boolean; compact?: boolean }) {
  const t = useTheme();
  const { person } = useApp();
  const total = card.steps.length;
  const can = person?.role === 'adult' || person?.id === card.person.id;
  const status = !total ? '—' : card.completed ? '✓ Done' : card.doneCount ? `${card.doneCount}/${total}` : 'Start';
  return (
    <View style={{ backgroundColor: t.surface, borderColor: t.border, borderWidth: 1, borderRadius: 20, overflow: 'hidden', marginBottom: 12 }}>
      <Pressable accessibilityRole="button" accessibilityLabel={`${card.routine.name} for ${displayName(card.person)}, ${card.doneCount} of ${total} done`} disabled={!can || !total} onPress={onOpen}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, opacity: can ? 1 : 0.55 }}>
        {showWho ? <Avatar person={card.person} size={44} /> : <EmojiTile emoji={card.routine.emoji} size={50} />}
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Text style={{ color: t.text, fontSize: 15.5, fontWeight: '700' }}>{showWho ? `${card.routine.emoji} ` : ''}{card.routine.name}</Text>
          <Text style={{ color: t.muted, fontSize: 12.5 }}>{showWho ? `${displayName(card.person)} · ` : ''}{total ? `${total} step${total === 1 ? '' : 's'} today` : 'No steps today'} · +{card.routine.points} ★</Text>
        </View>
        <Pill label={status} tone={card.completed ? 'ok' : undefined} />
      </Pressable>
      <Bar value={total ? card.doneCount / total : 0} tone={GREEN} style={{ marginHorizontal: 14, marginBottom: 10 }} />
      {person?.role === 'adult' && !compact && onEdit ? <View style={{ marginHorizontal: 10, marginBottom: 4 }}><LinkButton icon="pencil-outline" label="Edit routine" onPress={onEdit} /></View> : null}
    </View>
  );
}

/** The steps of one routine for one person: the next step big, then the list. An adult can tick them for a child. */
export function RunSheet({ card, onClose }: { card: RoutineCard | null; onClose(): void }) {
  const t = useTheme();
  const { person, today } = useApp();
  const { step } = useActions();
  if (!card) return null;
  const target = person && person.id !== card.person.id ? { id: card.person.id, role: card.person.role } : null;
  const next = card.steps.find(s => !card.doneIds.includes(s.id));
  const title = `${card.routine.emoji} ${card.routine.name}${person && person.id !== card.person.id ? ` · ${displayName(card.person)}` : ''}`;
  return (
    <Sheet visible onClose={onClose} title={title}>
      <Bar value={card.steps.length ? card.doneCount / card.steps.length : 0} tone={GREEN} />
      {next ? (
        <View style={{ alignItems: 'center', paddingTop: 18, paddingBottom: 8 }}>
          <Text style={{ fontSize: 72 }}>{next.emoji || '👉'}</Text>
          <Text style={{ color: t.text, fontSize: 26, fontWeight: '800', textAlign: 'center', marginTop: 8, marginBottom: 18 }}>{next.text}</Text>
          <Primary label="Done" icon="check" onPress={() => step(card.routine.id, today, next.id, true, target)} style={{ alignSelf: 'stretch', paddingVertical: 18, borderRadius: 22 }} />
        </View>
      ) : (
        <View style={{ alignItems: 'center', paddingTop: 18, paddingBottom: 8 }}>
          <Text style={{ fontSize: 72 }}>🎉</Text>
          <Text style={{ color: t.text, fontSize: 26, fontWeight: '800', marginTop: 8 }}>All steps done!</Text>
        </View>
      )}
      <H4>Today's steps</H4>
      {card.steps.map(s => {
        const on = card.doneIds.includes(s.id);
        return (
          <Pressable key={s.id} accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={() => step(card.routine.id, today, s.id, !on, target)}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 6 }}>
            <MaterialCommunityIcons name={on ? 'check-circle' : 'circle-outline'} size={24} color={on ? GREEN : t.muted} />
            <Text style={{ flex: 1, color: t.text, fontSize: 15, fontWeight: '600', textDecorationLine: on ? 'line-through' : 'none', opacity: on ? 0.6 : 1 }}>{s.emoji} {s.text}</Text>
          </Pressable>
        );
      })}
    </Sheet>
  );
}

export function RoutinesTab({ filter, onFilter }: { filter: string | null; onFilter(id: string | null): void }) {
  const { choresData, people, person, today } = useApp();
  const [open, setOpen] = useState<{ routineId: string; personId: string } | null>(null);
  const [editing, setEditing] = useState<Routine | null | undefined>(undefined);
  const [adding, setAdding] = useState(false);
  const cards = routineCards(choresData, people, today, filter, true);
  const openCard = open ? cards.find(c => c.routine.id === open.routineId && c.person.id === open.personId) ?? null : null;
  const isAdult = person?.role === 'adult';
  return (
    <View>
      <H3 right={isAdult ? <Primary icon="plus" label="Add routine" onPress={() => setAdding(true)} /> : undefined}>Routines</H3>
      {isAdult && people.length > 1 ? <PersonChips people={people} value={filter} onChange={onFilter} /> : null}
      {cards.length
        ? <RoutineGroups cards={cards} onOpen={c => setOpen({ routineId: c.routine.id, personId: c.person.id })} onEdit={id => setEditing(choresData.routines.find(r => r.id === id))} />
        : <Empty emoji="☀️" text={isAdult ? 'No routines yet. Start from a morning or evening routine.' : 'No routines for you yet.'} />}
      <RunSheet card={openCard} onClose={() => setOpen(null)} />
      <RoutineForm routine={editing} onClose={() => setEditing(undefined)} />
      <AddRoutine open={adding} onClose={() => setAdding(false)} />
    </View>
  );
}

/** Routine cards, grouped under each person (a heading only when there is more than one). */
export function RoutineGroups({ cards, compact, onOpen, onEdit }: { cards: RoutineCard[]; compact?: boolean; onOpen(c: RoutineCard): void; onEdit?: (routineId: string) => void }) {
  const t = useTheme();
  const groups: { person: RoutineCard['person']; cards: typeof cards }[] = [];
  for (const c of cards) {
    const g = groups.find(x => x.person.id === c.person.id);
    if (g) g.cards.push(c); else groups.push({ person: c.person, cards: [c] });
  }
  const heads = groups.length > 1;
  return (
    <>
      {groups.map(g => (
        <View key={g.person.id}>
          {heads ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 16, marginBottom: 6, marginHorizontal: 4 }}>
              <Avatar person={g.person} size={28} />
              <Text style={{ color: t.text, fontSize: 15, fontWeight: '800' }}>{displayName(g.person)}</Text>
            </View>
          ) : null}
          {g.cards.map(c => <RoutineCardView key={`${c.routine.id}:${c.person.id}`} card={c} showWho={!heads} compact={compact} onOpen={() => onOpen(c)} onEdit={onEdit ? () => onEdit(c.routine.id) : undefined} />)}
        </View>
      ))}
    </>
  );
}
