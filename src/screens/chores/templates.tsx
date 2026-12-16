import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Body, Button, Field, Label, Sheet, Toggle } from '@/components/ui';
import * as L from '@/core/chores-logic';
import { dayLabel } from '@/core/chores-view';
import { CHORE_TEMPLATES, REWARD_TEMPLATES, ROUTINE_TEMPLATES, type ChoreTemplate, type RoutineTemplate, type SeasonalJob } from '@/core/hub-lists.generated';
import { SEASONAL_POINTS, bySeason, jobState, monthsText, nextDate, suggestions } from '@/core/seasonal';
import { useApp } from '@/data/app-context';
import { useTheme } from '@/theme/theme';
import { useActions } from './actions';
import { ChoreForm, RoutineForm } from './forms';
import { Text } from '@/components/text';
import { H3, LinkButton, ListCard, Mini, Row } from './hub-bits';

/** A line to tap: a picture, a name, a few words, and an arrow or buttons. */
function Line({ emoji, name, hint, onPress, right }: { emoji: string; name: string; hint?: string; onPress?: () => void; right?: React.ReactNode }) {
  const t = useTheme();
  return (
    <Pressable disabled={!onPress} onPress={onPress} accessibilityRole={onPress ? 'button' : undefined} accessibilityLabel={onPress ? name : undefined}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, borderRadius: 16, backgroundColor: t.surface, opacity: pressed ? 0.7 : 1 })}>
      <Text style={{ fontSize: 24 }}>{emoji}</Text>
      <View style={{ flex: 1 }}>
        <Text style={{ color: t.text, fontSize: 15, fontWeight: '700' }}>{name}</Text>
        {hint ? <Text style={{ color: t.muted, fontSize: 12 }}>{hint}</Text> : null}
      </View>
      {right ?? <Text style={{ color: t.muted, fontSize: 20 }}>›</Text>}
    </Pressable>
  );
}

/** Adding and skipping seasonal jobs. */
function useSeasonal() {
  const { choresData, today, north } = useApp();
  const { act } = useActions();
  const state = L.seasonalState(choresData);
  return {
    today, north, ...state,
    /** A one-off chore for the coming weekend (or, out of season, the first weekend of the job's next month). */
    add: async (job: SeasonalJob): Promise<string | null> => {
      const date = nextDate(job.months, today);
      const done = await act(d => {
        // a second tap must not make a second chore
        if (d.seasonal?.handled[job.id]?.how === 'added' && jobState(d.seasonal.handled, job.id, today)) return true;
        d.chores.push(L.cleanChore({ name: job.name, emoji: job.emoji, points: SEASONAL_POINTS, assignees: [], recurrence: { type: 'once', date }, start: date, due_time: null, remind: false, requires_approval: true, notes: job.hint }, today));
        L.setSeasonal(d, today, { itemId: job.id, how: 'added', on: date });
        return true;
      });
      return done ? date : null;
    },
    mark: (itemId: string, how: 'skipped' | null) => act(d => L.setSeasonal(d, today, { itemId, how })),
    setEnabled: (enabled: boolean) => act(d => L.setSeasonal(d, today, { enabled })),
  };
}

/** Every seasonal job, by season, with what the family has done with each. */
export function SeasonalSheet({ visible, onClose }: { visible: boolean; onClose(): void }) {
  const t = useTheme();
  const s = useSeasonal();
  if (!visible) return null;
  const month = Number(s.today.slice(5, 7));
  return (
    <Sheet visible onClose={onClose} title="Seasonal jobs" full>
      <Body muted>Add puts a job on the chore list for the next weekend that suits it.</Body>
      <Toggle label="Suggest jobs for this time of year" value={s.enabled} onChange={s.setEnabled} />
      {bySeason(s.today, s.north).map(({ season, jobs }) => (
        <View key={season} style={{ gap: 8 }}>
          <Label>{season}</Label>
          {jobs.map(j => {
            const state = jobState(s.handled, j.id, s.today);
            return (
              <Line key={j.id} emoji={j.emoji} name={j.name} hint={[j.months.includes(month) ? 'Now' : null, monthsText(j.months), j.hint].filter(Boolean).join(' · ')}
                right={state === 'added' ? <Button kind="quiet" label="✓ Added" onPress={() => s.mark(j.id, null)} style={{ paddingVertical: 6, paddingHorizontal: 12 }} />
                  : state === 'skipped' ? <Button kind="quiet" label="Skipped · undo" onPress={() => s.mark(j.id, null)} style={{ paddingVertical: 6, paddingHorizontal: 12 }} />
                  : <Button label="Add" onPress={() => { void s.add(j); }} style={{ paddingVertical: 6, paddingHorizontal: 16 }} />} />
            );
          })}
        </View>
      ))}
      <Text style={{ color: t.muted, fontSize: 12, textAlign: 'center' }}>The list is the same one the hub in Home Assistant uses.</Text>
      <Button kind="quiet" label="Close" onPress={onClose} />
    </Sheet>
  );
}

/** "In season now": up to three jobs for grown-ups to add or pass over. */
export function SeasonalCard() {
  const t = useTheme();
  const { person } = useApp();
  const s = useSeasonal();
  const [all, setAll] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  if (person?.role !== 'adult' || !s.enabled) return null;
  const now = suggestions(s.handled, s.today, s.north);
  const shown = now.slice(0, 3);
  return (
    <View>
      {now.length ? <H3 count={now.length}>In season now</H3> : null}
      {shown.length ? (
        <ListCard>
          {shown.map((j, n) => (
            <Row key={j.id} last={n === shown.length - 1} emoji={j.emoji} title={j.name} sub={j.hint}
              right={
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <Mini ok round icon="plus" a11y={`Add ${j.name} as a chore`} onPress={() => { void s.add(j).then(date => { if (date) setNotice(`${j.name}: added for ${dayLabel(date, s.today)}.`); }); }} />
                  <Mini round icon="close" a11y={`Not this year: ${j.name}`} onPress={() => { void s.mark(j.id, 'skipped'); }} />
                </View>} />
          ))}
        </ListCard>
      ) : null}
      {notice ? <Text accessibilityLiveRegion="polite" style={{ color: t.muted, fontSize: 13, marginTop: 6 }}>{notice}</Text> : null}
      <LinkButton icon="sprout-outline" label="All seasonal jobs" onPress={() => setAll(true)} />
      <SeasonalSheet visible={all} onClose={() => setAll(false)} />
    </View>
  );
}

/** Adding a chore: make your own, take a seasonal job, or pick a ready-made one (which can be changed before saving). */
export function AddChore({ open, onClose }: { open: boolean; onClose(): void }) {
  const t = useTheme();
  const [search, setSearch] = useState('');
  const [chosen, setChosen] = useState<{ template: ChoreTemplate | null } | null>(null);
  const [seasonal, setSeasonalOpen] = useState(false);
  const close = () => { setSearch(''); setChosen(null); setSeasonalOpen(false); onClose(); };
  const q = search.trim().toLowerCase();
  const found = CHORE_TEMPLATES.filter(c => !q || c.name.toLowerCase().includes(q));
  const groups = [...new Set(found.map(c => c.group))];
  return (
    <>
      <Sheet visible={open && !chosen && !seasonal} onClose={close} title="Add a chore" full>
        <Line emoji="✏️" name="Create your own" hint="Name it, pick an emoji and points" onPress={() => setChosen({ template: null })} />
        <Line emoji="🌱" name="Seasonal jobs" hint="Garden and home jobs for this time of year" onPress={() => setSeasonalOpen(true)} />
        <Field label="Standard chores" value={search} onChangeText={setSearch} placeholder="Search chores" />
        {groups.map(g => (
          <View key={g} style={{ gap: 8 }}>
            <Label>{g}</Label>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {found.filter(c => c.group === g).map(c => (
                <Pressable key={c.name} accessibilityRole="button" accessibilityLabel={`${c.name}, ${c.points} points`} onPress={() => setChosen({ template: c })}
                  style={({ pressed }) => ({ width: 108, minHeight: 100, alignItems: 'center', justifyContent: 'center', gap: 4, padding: 8, borderRadius: 16, backgroundColor: t.surface, opacity: pressed ? 0.7 : 1 })}>
                  <Text style={{ fontSize: 28 }}>{c.emoji}</Text>
                  <Text numberOfLines={2} style={{ color: t.text, fontSize: 12.5, fontWeight: '700', textAlign: 'center' }}>{c.name}</Text>
                  <Text style={{ color: t.muted, fontSize: 11 }}>{c.points} ★</Text>
                </Pressable>
              ))}
            </View>
          </View>
        ))}
        {!found.length ? <Body muted>Nothing matches. Create your own instead.</Body> : null}
      </Sheet>
      <SeasonalSheet visible={open && seasonal} onClose={() => setSeasonalOpen(false)} />
      <ChoreForm chore={open && chosen ? null : undefined} template={chosen?.template} onClose={close} />
    </>
  );
}

/** Adding a routine: blank, or starting from a ready-made one. */
export function AddRoutine({ open, onClose }: { open: boolean; onClose(): void }) {
  const [chosen, setChosen] = useState<{ template: RoutineTemplate | null } | null>(null);
  const close = () => { setChosen(null); onClose(); };
  return (
    <>
      <Sheet visible={open && !chosen} onClose={close} title="Add a routine">
        {ROUTINE_TEMPLATES.map(r => <Line key={r.name} emoji={r.emoji} name={r.name} hint={`${r.steps.length} steps · ${r.points} points`} onPress={() => setChosen({ template: r })} />)}
        <Line emoji="✏️" name="Create your own" hint="Choose the steps yourself" onPress={() => setChosen({ template: null })} />
      </Sheet>
      <RoutineForm routine={open && chosen ? null : undefined} template={chosen?.template} onClose={close} />
    </>
  );
}

/** The ready-made rewards: tap one to add it, change its cost afterwards if you like. */
export function StandardRewards({ visible, onClose }: { visible: boolean; onClose(): void }) {
  const { choresData } = useApp();
  const { act } = useActions();
  if (!visible) return null;
  const has = (name: string) => choresData.rewards.some(r => r.name.toLowerCase() === name.toLowerCase());
  const add = (list: typeof REWARD_TEMPLATES) => act(d => {
    for (const r of list) if (!d.rewards.some(x => x.name.toLowerCase() === r.name.toLowerCase())) d.rewards.push(L.cleanReward({ ...r, active: true }));
    return true;
  });
  return (
    <Sheet visible onClose={onClose} title="Standard rewards" full>
      <Button label="Add them all" onPress={() => { void add(REWARD_TEMPLATES); }} disabled={REWARD_TEMPLATES.every(r => has(r.name))} />
      {REWARD_TEMPLATES.map(r => (
        <Line key={r.name} emoji={r.emoji} name={r.name} hint={`${r.cost} points`}
          right={has(r.name) ? <Body muted>✓ Added</Body> : <Button label="Add" onPress={() => { void add([r]); }} style={{ paddingVertical: 6, paddingHorizontal: 16 }} />} />
      ))}
      <Button kind="quiet" label="Close" onPress={onClose} />
    </Sheet>
  );
}
