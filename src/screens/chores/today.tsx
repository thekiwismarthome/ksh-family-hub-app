// The Today tab, as the hub draws it: the date, All / Chores / Routines / Calendar, who to look at, then waiting for
// approval, overdue, routines, to do, the calendar, in-season jobs and what is done.
import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Text } from '@/components/text';
import { Avatar } from '@/components/ui';
import { agenda, timeText, CATEGORY_COLOURS } from '@/core/calendar-view';
import { HA_COLOUR } from '@/core/ha-calendar';
import { addDays } from '@/core/dates';
import { dayLabel, dayView, routineCards, waitingForAdult, type Row as ChoreRow } from '@/core/chores-view';
import { displayName } from '@/core/people';
import type { Chore } from '@/core/chores-logic';
import { useApp } from '@/data/app-context';
import { useTheme } from '@/theme/theme';
import { useActions } from './actions';
import { ChoreForm } from './forms';
import { CheckButton, Empty, EmojiTile, H3, LinkButton, ListCard, Mini, Pill, PersonChips, RED, Row, WhoFaces } from './hub-bits';
import { RoutineGroups, RunSheet } from './routines';
import { SeasonalCard } from './templates';

type Seg = 'all' | 'chores' | 'routines' | 'calendar';
const SEGMENTS: [Seg, string][] = [['all', 'All'], ['chores', 'Chores'], ['routines', 'Routines'], ['calendar', 'Calendar']];

const weekday = (day: string) => new Date(`${day}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short' });
const nowHHMM = () => { const d = new Date(); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };

export function TodayTab({ filter, onFilter }: { filter: string | null; onFilter(id: string | null): void }) {
  const t = useTheme();
  const router = useRouter();
  const { choresData, calendarData, haEvents, people, person, today } = useApp();
  const { complete, approve, reject, reopen } = useActions();
  const [seg, setSeg] = useState<Seg>('all');
  const [day, setDay] = useState(today);
  const [run, setRun] = useState<{ routineId: string; personId: string } | null>(null);
  const [editing, setEditing] = useState<Chore | null | undefined>(undefined);
  const isAdult = person?.role === 'adult';
  const who = (ids: string[]) => people.filter(p => ids.includes(p.id));
  const view = dayView(choresData, day, today, filter, person ? { id: person.id, role: person.role } : null);
  const waiting = isAdult ? waitingForAdult(choresData).chores : [];
  const showChores = seg === 'all' || seg === 'chores';
  const routines = seg === 'all' || seg === 'routines' ? routineCards(choresData, people, day, filter) : [];
  const running = run ? routines.find(c => c.routine.id === run.routineId && c.person.id === run.personId) ?? null : null;
  const me = person ? { id: person.id, role: person.role } : null;
  const events = useMemo(() => (seg === 'all' || seg === 'calendar' ? agenda(calendarData, day, 1, me, haEvents)[0]?.entries ?? [] : []),
    [seg, calendarData, day, haEvents, person?.id, person?.role]);
  const dateText = new Date(`${day}T12:00:00`).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
  const doneRows = [...view.waiting, ...view.done];

  const item = ({ chore, item: i, canDo }: ChoreRow, last: boolean) => {
    const finished = i.status === 'done' || i.status === 'approved';
    const doneBy = i.done_by ? people.find(p => p.id === i.done_by) : null;
    const assignees = who(chore.assignees);
    const faces = finished ? (doneBy ? [doneBy] : []) : assignees;
    const mine = i.done_by === person?.id;
    const canUndo = i.status === 'done' ? (isAdult || mine) : i.status === 'approved' && isAdult;
    const overdueNow = i.status !== 'approved' && i.status !== 'done' && i.date === today && !!chore.due_time && chore.due_time < nowHHMM();
    return (
      <ItemLine key={`${chore.id}:${i.date}`} chore={chore} faces={faces} last={last} strike={finished}
        onPress={isAdult ? () => setEditing(chore) : undefined}
        sub={
          <>
            {finished ? `${doneBy ? displayName(doneBy) : 'Someone'} did it` : assignees.length ? assignees.map(displayName).join(', ') : 'Anyone'}
            {i.date < today ? <>{' · '}<Text style={{ color: RED }}>{dayLabel(i.date, today)}</Text></>
              : i.until && i.until > i.date && !finished ? ` · By ${weekday(i.until)}${chore.due_time ? ` ${chore.due_time}` : ''}`
              : chore.due_time ? <>{' · '}<Text style={{ color: overdueNow ? RED : undefined }}>{overdueNow ? 'Was due' : 'Due'} {chore.due_time}</Text></> : null}
            {chore.points ? ` · +${chore.points} ★` : ''}
          </>}
        note={i.status === 'rejected' && i.note ? `Sent back: ${i.note}` : null}
        right={!finished
          ? <CheckButton label={`Mark ${chore.name} as done`} disabled={!canDo} onPress={() => complete(chore.id, i.date)} />
          : i.status === 'done'
            ? <Pill label="Waiting" tone="wait" disabled={!canUndo} onPress={() => reopen(chore.id, i.date)} a11y={canUndo ? 'Take it back' : 'Waiting for approval'} />
            : <Pill label={`✓ ${chore.points ? `+${chore.points}` : 'Done'}`} tone="ok" disabled={!canUndo} onPress={() => reopen(chore.id, i.date)} a11y={canUndo ? 'Undo' : 'Done'} />}
      />
    );
  };

  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 6, marginHorizontal: 4, minHeight: 36 }}>
        <Text style={{ color: t.muted, fontSize: 14, flex: 1 }}>{dateText}</Text>
        {day !== today ? <LinkButton label="Today" onPress={() => setDay(today)} /> : null}
        <Mini round icon="chevron-left" a11y="Day before" onPress={() => setDay(addDays(day, -1))} />
        <View style={{ width: 6 }} />
        <Mini round icon="chevron-right" a11y="Day after" onPress={() => setDay(addDays(day, 1))} />
      </View>

      <View accessibilityRole="tablist" style={{ flexDirection: 'row', borderWidth: 1, borderColor: t.border, borderRadius: 999, overflow: 'hidden', marginTop: 10, marginBottom: 6 }}>
        {SEGMENTS.map(([k, l]) => (
          <Pressable key={k} accessibilityRole="tab" accessibilityState={{ selected: seg === k }} onPress={() => setSeg(k)}
            style={{ flex: 1, paddingVertical: 10, alignItems: 'center', backgroundColor: seg === k ? t.accent : 'transparent' }}>
            <Text style={{ color: seg === k ? t.accentInk : t.muted, fontWeight: '700', fontSize: 15 }}>{l}</Text>
          </Pressable>
        ))}
      </View>

      {showChores && isAdult && people.length > 1 ? <PersonChips people={people} value={filter} onChange={onFilter} /> : null}

      {showChores && waiting.length ? (
        <>
          <H3>Waiting for approval</H3>
          <ListCard>
            {waiting.map((w, n) => {
              const by = people.find(p => p.id === w.done_by);
              return (
                <ApprovalLine key={`${w.chore_id}:${w.date}`} last={n === waiting.length - 1} by={by ?? null} emoji={w.chore!.emoji} name={w.chore!.name}
                  sub={`${by ? displayName(by) : 'Someone'} · ${w.date === today ? 'today' : dayLabel(w.date, today)} · +${w.chore!.points} ★`}
                  onApprove={() => approve(w.chore_id, w.date)} onReject={() => reject(w.chore_id, w.date)} />
              );
            })}
          </ListCard>
        </>
      ) : null}

      {showChores && view.overdue.length ? (
        <>
          <H3 late count={view.overdue.length}>Overdue</H3>
          <ListCard>{view.overdue.map((r, n) => item(r, n === view.overdue.length - 1))}</ListCard>
        </>
      ) : null}

      {seg === 'all' || seg === 'routines' ? (
        routines.length ? (
          <>
            <H3>Routines</H3>
            <RoutineGroups cards={routines} compact onOpen={c => { if (day === today) setRun({ routineId: c.routine.id, personId: c.person.id }); }} />
          </>
        ) : seg === 'routines' ? <Empty emoji="☀️" text="No routines for you today." /> : null
      ) : null}

      {showChores ? (
        <>
          <H3 count={view.todo.length}>To do</H3>
          {view.todo.length
            ? <ListCard>{view.todo.map((r, n) => item(r, n === view.todo.length - 1))}</ListCard>
            : <Empty emoji="🎉" text={doneRows.length ? 'All done for today!' : choresData.chores.length ? 'No chores today.' : isAdult ? 'Add the first chore to get started.' : 'A grown-up has not added any chores yet.'} />}
        </>
      ) : null}

      {seg === 'all' || seg === 'calendar' ? (
        events.length ? (
          <>
            <H3>{day === today ? 'Calendar today' : 'Calendar'}</H3>
            <ListCard>
              {events.map((e, n) => {
                const ev = e.kind === 'event' ? e.occ : e.kind === 'ha' ? e.ha : null;
                if (!ev) return null;
                const colour = e.kind === 'event' ? CATEGORY_COLOURS[e.occ.category] : HA_COLOUR;
                const people_ = e.kind === 'event' ? who(e.occ.people) : [];
                return (
                  <Row key={n} small last={n === events.length - 1} lead={<EmojiTile emoji={e.kind === 'event' ? e.occ.emoji : '🗓️'} tint={`${colour}38`} />}
                    title={ev.title} sub={`${timeText(ev)}${ev.location ? ` · ${ev.location}` : ''}`}
                    right={people_.length ? <WhoFaces people={people_} size={28} /> : undefined} />
                );
              })}
            </ListCard>
            <LinkButton icon="calendar-month-outline" label="Open the calendar" onPress={() => router.push('/calendar')} />
          </>
        ) : seg === 'calendar' ? <Empty emoji="🗓️" text="Nothing in the calendar today." /> : null
      ) : null}

      {showChores && day === today ? <SeasonalCard /> : null}

      {showChores && doneRows.length ? (
        <>
          <H3>Done</H3>
          <ListCard>{doneRows.map((r, n) => item(r, n === doneRows.length - 1))}</ListCard>
        </>
      ) : null}

      <ChoreForm chore={editing} onClose={() => setEditing(undefined)} />
      <RunSheet card={running} onClose={() => setRun(null)} />
    </View>
  );
}

/** A chore on the Today list: faces, its picture, its words, and the tick, pill or buttons at the end. */
function ItemLine({ chore, faces, sub, note, right, last, strike, onPress }: {
  chore: Chore; faces: import('@/core/people').Person[]; sub: React.ReactNode; note: string | null; right: React.ReactNode; last: boolean; strike: boolean; onPress?: () => void;
}) {
  return (
    <Row who={faces[0] ?? null} lead={<WhoFaces people={faces} />} emoji={chore.emoji} title={chore.name} sub={sub} right={right} last={last} strike={strike} onPress={onPress}
      label={onPress ? `Edit ${chore.name}` : undefined}>
      {note ? <Text style={{ color: RED, fontSize: 12.5 }}>{note}</Text> : null}
    </Row>
  );
}

/** One chore waiting for a grown-up's yes. */
function ApprovalLine({ by, emoji, name, sub, onApprove, onReject, last }: {
  by: import('@/core/people').Person | null; emoji: string; name: string; sub: string; onApprove(): void; onReject(): void; last: boolean;
}) {
  return (
    <Row last={last} lead={by ? <Avatar person={by} size={34} /> : undefined} emoji={emoji} title={name} sub={sub}
      right={<View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><Mini ok icon="check" label="Approve" onPress={onApprove} /><Mini round icon="undo" a11y="Send back" onPress={onReject} /></View>} />
  );
}
