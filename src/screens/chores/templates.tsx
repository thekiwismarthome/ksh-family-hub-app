import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Sheet } from '@/components/ui';
import { Input } from '@/components/hub-form';
import * as L from '@/core/chores-logic';
import { dayLabel } from '@/core/chores-view';
import { CHORE_TEMPLATES, REWARD_TEMPLATES, ROUTINE_TEMPLATES, type ChoreTemplate, type RoutineTemplate, type SeasonalJob } from '@/core/hub-lists.generated';
import { SEASONAL_POINTS, bySeason, jobState, monthsText, nextDate, suggestions } from '@/core/seasonal';
import { useApp } from '@/data/app-context';
import { useTheme } from '@/theme/theme';
import { useWide } from '@/theme/layout';
import { useActions } from './actions';
import { ChoreForm, RewardForm, RoutineForm } from './forms';
import { Text } from '@/components/text';
import { GOLD, H3, H4, LinkButton, ListCard, Mini, Muted, Row } from './hub-bits';

/** A row to tap, as in the hub: a picture in a square, a name, a few words and an icon. */
function Line({ emoji, name, hint, onPress, icon = 'chevron-right', disabled }: { emoji: string; name: string; hint?: string; onPress(): void; icon?: keyof typeof MaterialCommunityIcons.glyphMap; disabled?: boolean }) {
  const t = useTheme();
  return (
    <Pressable disabled={disabled} onPress={onPress} accessibilityRole="button" accessibilityLabel={name} accessibilityState={{ disabled: !!disabled }}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, paddingHorizontal: 6, borderRadius: 16, backgroundColor: pressed ? t.surface2 : 'transparent', opacity: disabled ? 0.55 : 1 })}>
      <View style={{ width: 42, height: 42, borderRadius: 14, backgroundColor: t.surface2, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ fontSize: 22 }}>{emoji}</Text>
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ color: t.text, fontSize: 15, fontWeight: '700' }}>{name}</Text>
        {hint ? <Text style={{ color: t.muted, fontSize: 12.5 }}>{hint}</Text> : null}
      </View>
      <MaterialCommunityIcons name={icon} size={22} color={t.muted} />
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
export function SeasonalSheet({ visible, onClose, onBack }: { visible: boolean; onClose(): void; onBack?: () => void }) {
  const s = useSeasonal();
  if (!visible) return null;
  const month = Number(s.today.slice(5, 7));
  return (
    <Sheet visible onClose={onClose} onBack={onBack} title="Seasonal jobs" full>
      <Muted>Add puts a job on the chore list for the next weekend that suits it.</Muted>
      {bySeason(s.today, s.north).map(({ season, jobs }) => (
        <View key={season} style={{ gap: 6 }}>
          <H4>{season}</H4>
          <ListCard>
            {jobs.map((j, n) => {
              const state = jobState(s.handled, j.id, s.today);
              return (
                <Row key={j.id} last={n === jobs.length - 1} emoji={j.emoji} title={j.name} sub={[j.months.includes(month) ? 'Now' : null, monthsText(j.months), j.hint].filter(Boolean).join(' · ')}
                  right={state === 'added' ? <Mini label="✓ Added" a11y={`${j.name} is added. Show the Add button again`} onPress={() => { void s.mark(j.id, null); }} />
                    : state === 'skipped' ? <Mini label="Skipped · undo" onPress={() => { void s.mark(j.id, null); }} />
                    : <Mini ok icon="plus" label="Add" a11y={`Add ${j.name} as a chore`} onPress={() => { void s.add(j); }} />} />
              );
            })}
          </ListCard>
        </View>
      ))}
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
  const wide = useWide();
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
        <View>
          <Line emoji="✏️" name="Create your own" hint="Name it, pick an emoji and points" onPress={() => setChosen({ template: null })} />
          <Line emoji="🌱" name="Seasonal jobs" hint="Garden and home jobs for this time of year" onPress={() => setSeasonalOpen(true)} />
        </View>
        <View>
          <H3>Standard chores</H3>
          <Input a11y="Search chores" value={search} onChangeText={setSearch} placeholder="Search chores" />
          {groups.map(g => (
          <View key={g}>
            <H4>{g}</H4>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {found.filter(c => c.group === g).map(c => (
                <Pressable key={c.name} accessibilityRole="button" accessibilityLabel={`${c.name}, ${c.points} points`} onPress={() => setChosen({ template: c })}
                  style={({ pressed }) => ({ width: wide ? '18.8%' : '31.6%', minHeight: 100, alignItems: 'center', justifyContent: 'center', gap: 3, paddingVertical: 12, paddingHorizontal: 6, borderRadius: 16, borderWidth: 1, borderColor: pressed ? t.accent : t.border, backgroundColor: t.surface })}>
                  <Text style={{ fontSize: 30 }}>{c.emoji}</Text>
                  <Text numberOfLines={2} style={{ color: t.text, fontSize: 13, lineHeight: 16, fontWeight: '700', textAlign: 'center' }}>{c.name}</Text>
                  <Text style={{ color: GOLD, fontSize: 12, fontWeight: '700' }}>{c.points} ★</Text>
                </Pressable>
              ))}
            </View>
          </View>
          ))}
          {!found.length ? <Muted>Nothing matches. Create your own instead.</Muted> : null}
        </View>
      </Sheet>
      <SeasonalSheet visible={open && seasonal} onClose={close} onBack={() => setSeasonalOpen(false)} />
      <ChoreForm chore={open && chosen ? null : undefined} template={chosen?.template} onClose={close} onBack={() => setChosen(null)} />
    </>
  );
}

/** Adding a routine: a ready-made one, or blank. */
export function AddRoutine({ open, onClose }: { open: boolean; onClose(): void }) {
  const [chosen, setChosen] = useState<{ template: RoutineTemplate | null } | null>(null);
  const close = () => { setChosen(null); onClose(); };
  return (
    <>
      <Sheet visible={open && !chosen} onClose={close} title="Add a routine">
        <View>
          {ROUTINE_TEMPLATES.map(r => <Line key={r.name} emoji={r.emoji} name={r.name} hint={`${r.steps.length} steps · ${r.steps.map(s => s.emoji).join(' ')}`} onPress={() => setChosen({ template: r })} />)}
          <Line emoji="✏️" name="Create your own" hint="Your own steps" onPress={() => setChosen({ template: null })} />
        </View>
      </Sheet>
      <RoutineForm routine={open && chosen ? null : undefined} template={chosen?.template} onClose={close} onBack={() => setChosen(null)} />
    </>
  );
}

/** Adding a reward: make your own, or tap a ready-made one (its cost can be changed afterwards). */
export function AddReward({ visible, onClose }: { visible: boolean; onClose(): void }) {
  const { choresData } = useApp();
  const { act } = useActions();
  const [own, setOwn] = useState(false);
  const close = () => { setOwn(false); onClose(); };
  const has = (name: string) => choresData.rewards.some(r => r.name.toLowerCase() === name.toLowerCase());
  const add = (list: typeof REWARD_TEMPLATES) => act(d => {
    for (const r of list) if (!d.rewards.some(x => x.name.toLowerCase() === r.name.toLowerCase())) d.rewards.push(L.cleanReward({ ...r, active: true }));
    return true;
  });
  return (
    <>
      <Sheet visible={visible && !own} onClose={close} title="Add a reward" full>
        <Line emoji="✏️" name="Create your own" hint="Name it, pick an emoji and the points it costs" onPress={() => setOwn(true)} />
        <H3>Standard rewards</H3>
        <View>
          {REWARD_TEMPLATES.map(r => (
            <Line key={r.name} emoji={r.emoji} name={r.name} hint={`${r.cost} ★`} disabled={has(r.name)} icon={has(r.name) ? 'check-circle' : 'plus-circle-outline'} onPress={() => { void add([r]); }} />
          ))}
        </View>
        <Muted>Tap one to add it. You can change what it costs afterwards.</Muted>
        {REWARD_TEMPLATES.some(r => !has(r.name)) ? <LinkButton icon="playlist-plus" label="Add them all" onPress={() => { void add(REWARD_TEMPLATES); }} /> : null}
      </Sheet>
      <RewardForm reward={visible && own ? null : undefined} onClose={close} onBack={() => setOwn(false)} />
    </>
  );
}
