import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Body, Button, Card, Faces, Title } from '@/components/ui';
import { addDays } from '@/core/dates';
import { dayLabel, dayView, routineCards, type Row } from '@/core/chores-view';
import { useWide } from '@/theme/layout';
import { RoutineCardView, RunSheet } from './routines';
import { displayName } from '@/core/people';
import { useApp } from '@/data/app-context';
import { useTheme } from '@/theme/theme';
import { ChoreForm } from './forms';
import { AddChore, SeasonalCard } from './templates';
import { useActions } from './actions';
import { Text } from '@/components/text';

export function TodayTab({ filter }: { filter: string | null }) {
  const t = useTheme();
  const wide = useWide();
  const [run, setRun] = useState<{ routineId: string; personId: string } | null>(null);
  const { choresData, people, person, today } = useApp();
  const { complete, approve, reject, reopen } = useActions();
  const [day, setDay] = useState(today);
  const [editing, setEditing] = useState<L | null | undefined>(undefined);
  const [adding, setAdding] = useState(false);
  const view = dayView(choresData, day, today, filter, person ? { id: person.id, role: person.role } : null);
  const isAdult = person?.role === 'adult';
  const who = (ids: string[]) => people.filter(p => ids.includes(p.id));

  const ChoreRow = ({ row, kind }: { row: Row; kind: 'todo' | 'waiting' | 'done' | 'overdue' }) => {
    const { chore, item } = row;
    const doneBy = item.done_by ? people.find(p => p.id === item.done_by) : null;
    const faces = chore.assignees.length ? who(chore.assignees) : [];
    const can = row.canDo;
    const size = wide ? 44 : 34;
    const mark = kind === 'todo' || kind === 'overdue' ? (
      <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: false, disabled: !can }} accessibilityLabel={`Mark ${chore.name} done`} disabled={!can}
        onPress={() => complete(chore.id, item.date)} hitSlop={6}
        style={{ width: size, height: size, borderRadius: size / 2, borderWidth: 2, borderColor: can ? (wide ? t.muted : t.accent) : t.border, alignItems: 'center', justifyContent: 'center' }}>
        {wide ? <Text style={{ color: can ? t.muted : t.border, fontWeight: '800', fontSize: 18 }}>✓</Text> : null}
      </Pressable>
    ) : (
      <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: kind === 'done' ? t.accent : t.surface2, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: kind === 'done' ? t.accentInk : t.muted, fontWeight: '800' }}>{kind === 'done' ? '✓' : '…'}</Text>
      </View>
    );
    return (
      <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
        wide && { backgroundColor: t.surface, borderWidth: 1, borderColor: t.border, borderRadius: 18, padding: 12, borderLeftWidth: kind === 'overdue' ? 4 : 1, borderLeftColor: kind === 'overdue' ? '#e5484d' : t.border }]}>
        {/* on a tablet, as in the hub: faces and the chore's picture first, the tick at the end */}
        {wide ? (
          <>
            {faces.length ? <Faces people={faces} size={34} /> : null}
            <View style={{ width: 42, height: 42, borderRadius: 13, backgroundColor: t.surface2, alignItems: 'center', justifyContent: 'center' }}><Text style={{ fontSize: 22 }}>{chore.emoji}</Text></View>
          </>
        ) : mark}
        <Pressable style={{ flex: 1 }} disabled={!isAdult} onPress={() => setEditing(chore)} accessibilityRole={isAdult ? 'button' : undefined} accessibilityLabel={isAdult ? `Edit ${chore.name}` : undefined}>
          <Text style={{ color: t.text, fontSize: 16, fontWeight: '700', textDecorationLine: kind === 'done' ? 'line-through' : 'none', opacity: kind === 'done' ? 0.6 : 1 }}>{wide ? '' : `${chore.emoji} `}{chore.name}</Text>
          <Text style={{ color: t.muted, fontSize: 12 }}>
            {[chore.points ? `${chore.points} pt${chore.points === 1 ? '' : 's'}` : null, chore.due_time ? `by ${chore.due_time}` : null,
              kind === 'overdue' ? dayLabel(item.date, today) : kind === 'todo' && item.until && item.until > item.date ? `any day up to ${dayLabel(item.until, today)}` : null, item.status === 'rejected' ? `Sent back${item.note ? `: ${item.note}` : ''}` : null,
              kind === 'waiting' && doneBy ? `${displayName(doneBy)} says it is done` : null].filter(Boolean).join(' · ')}
          </Text>
        </Pressable>
        {!wide && faces.length && !filter ? <Faces people={faces} /> : null}
        {kind === 'waiting' && isAdult ? (
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button label="✓" onPress={() => approve(chore.id, item.date)} style={{ paddingHorizontal: 16, paddingVertical: 8 }} />
            <Button kind="quiet" label="↩" onPress={() => reject(chore.id, item.date)} style={{ paddingHorizontal: 14, paddingVertical: 8 }} />
          </View>
        ) : null}
        {kind === 'waiting' && !isAdult && person?.id === item.done_by ? <Button kind="quiet" label="Undo" onPress={() => reopen(chore.id, item.date)} style={{ paddingVertical: 8, paddingHorizontal: 14 }} /> : null}
        {kind === 'done' && isAdult ? <Button kind="quiet" label="Undo" onPress={() => reopen(chore.id, item.date)} style={{ paddingVertical: 8, paddingHorizontal: 14 }} /> : null}
        {wide ? mark : null}
      </View>
    );
  };

  const heading = (title: string, alert?: boolean) => (
    <Text style={{ color: alert ? '#e5484d' : t.muted, fontSize: 12, fontWeight: '800', letterSpacing: 0.5, textTransform: 'uppercase', marginTop: 4 }}>{title}</Text>
  );
  const section = (title: string, rows: Row[], kind: 'todo' | 'waiting' | 'done' | 'overdue') => {
    if (!rows.length) return null;
    const body = (
      <>
        {heading(`${title} · ${rows.length}`, kind === 'overdue')}
        {rows.map(r => <ChoreRow key={`${r.chore.id}:${r.item.date}`} row={r} kind={kind} />)}
      </>
    );
    return wide ? <View style={{ gap: 8 }}>{body}</View> : <Card style={{ paddingVertical: 8 }}>{body}</Card>;
  };
  // the hub shows the day's routines under the chores; a phone has them on their own tab
  const routines = wide ? routineCards(choresData, people, day, filter) : [];
  const running = run ? routines.find(c => c.routine.id === run.routineId && c.person.id === run.personId) ?? null : null;

  const empty = !view.todo.length && !view.waiting.length && !view.done.length && !view.overdue.length;
  return (
    <View style={{ gap: 14 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Button kind="quiet" label="‹" onPress={() => setDay(addDays(day, -1))} style={{ paddingHorizontal: 18 }} />
        <Pressable accessibilityRole="button" accessibilityLabel="Go to today" onPress={() => setDay(today)} style={{ flex: 1, alignItems: 'center' }}>
          <Text style={{ color: t.text, fontSize: 18, fontWeight: '800' }}>{dayLabel(day, today)}</Text>
          {day !== today ? <Text style={{ color: t.accent, fontSize: 12, fontWeight: '700' }}>Back to today</Text> : null}
        </Pressable>
        <Button kind="quiet" label="›" onPress={() => setDay(addDays(day, 1))} style={{ paddingHorizontal: 18 }} />
      </View>
      {section('Behind', view.overdue, 'overdue')}
      {section('To do', view.todo, 'todo')}
      {section('Waiting for a grown-up', view.waiting, 'waiting')}
      {routines.length ? (
        <View style={{ gap: 8 }}>
          {heading('Routines')}
          {routines.map(c => <RoutineCardView key={`${c.routine.id}:${c.person.id}`} card={c} onOpen={() => { if (day === today) setRun({ routineId: c.routine.id, personId: c.person.id }); }} />)}
        </View>
      ) : null}
      {section('Done', view.done, 'done')}
      {day === today ? <SeasonalCard /> : null}
      {empty ? (
        <Card style={{ gap: 6 }}>
          <Title>Nothing to do</Title>
          <Body muted>{choresData.chores.length ? 'No chores on this day.' : isAdult ? 'Add the first chore to get started.' : 'A grown-up has not added any chores yet.'}</Body>
        </Card>
      ) : null}
      {isAdult ? <Button label="Add a chore" onPress={() => setAdding(true)} /> : null}
      <AddChore open={adding} onClose={() => setAdding(false)} />
      <ChoreForm chore={editing} onClose={() => setEditing(undefined)} />
      <RunSheet card={running} onClose={() => setRun(null)} />
    </View>
  );
}

type L = import('@/core/chores-logic').Chore;
