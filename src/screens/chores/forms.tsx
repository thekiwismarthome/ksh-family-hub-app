import { useEffect, useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Sheet } from '@/components/ui';
import { EmojiPicker } from '@/components/emoji-picker';
import { Actions, Chips, DateField, Group, Hint, HubChip, Input, PeopleChips, RoundStepper, Seg, SwitchRow } from '@/components/hub-form';
import * as L from '@/core/chores-logic';
import type { ChoreTemplate, RoutineTemplate } from '@/core/hub-lists.generated';
import { weekday } from '@/core/dates';
import { centsText, toCents } from '@/core/finance-logic';
import { displayName } from '@/core/people';
import { useApp } from '@/data/app-context';
import { useTheme } from '@/theme/theme';
import { formatTime } from '@/core/chores-view';
import { useActions } from './actions';
import { Text } from '@/components/text';
import { LinkButton } from './hub-bits';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const WORKDAYS = [0, 1, 2, 3, 4];
const WEEKENDS = [5, 6];
const same = (a: number[], b: number[]) => a.length === b.length && a.every(x => b.includes(x));
const flip = (days: number[], d: number) => (days.includes(d) ? days.filter(x => x !== d) : [...days, d].sort());

const confirm = (title: string, message: string, onYes: () => void, yes = 'Delete') =>
  Alert.alert(title, message, [{ text: 'Keep', style: 'cancel' }, { text: yes, style: 'destructive', onPress: onYes }]);

// ---- chore ---------------------------------------------------------------------------------------------------------------
type Repeats = 'daily' | 'weekly' | 'custom' | 'once';

/** `template` fills in a new chore picked from the ready-made list; `onBack` goes back to that list. */
export function ChoreForm({ chore, onClose, template, onBack }: { chore: L.Chore | null | undefined; onClose(): void; template?: ChoreTemplate | null; onBack?: () => void }) {
  const { people, today } = useApp();
  const { act } = useActions();
  const [f, setF] = useState<any>({});
  const [repeat, setRepeat] = useState<Repeats>('daily');
  const set = (patch: Record<string, unknown>) => setF((x: any) => ({ ...x, ...patch }));

  useEffect(() => {
    if (chore === undefined) return;
    const rec: any = chore?.recurrence ?? template?.recurrence ?? { type: 'daily' };
    setRepeat(rec.type);
    setF({
      name: chore?.name ?? template?.name ?? '', emoji: chore?.emoji ?? template?.emoji ?? '✅', points: chore?.points ?? template?.points ?? 1, assignees: chore?.assignees ?? [],
      start: chore ? (rec.type === 'once' ? rec.date : chore.start ?? rec.start ?? today) : today,
      days: rec.days ?? [], any: !!rec.any, every: rec.type === 'custom' ? rec.every : 2, unit: rec.type === 'custom' ? rec.unit : 'day',
      due: chore?.due_time ?? '', remind: chore?.remind ?? true, approval: chore?.requires_approval ?? true, active: chore?.active ?? true,
    });
  }, [chore, today, template]);
  if (chore === undefined) return null;

  const days: number[] = f.days ?? [];
  const byWeek = repeat === 'weekly' || (repeat === 'custom' && f.unit === 'week');
  const canBeOnce = byWeek && days.length > 1;
  const start: string = f.start || today;

  const save = async () => {
    const picked = days.length ? days : [weekday(today)];
    const any = canBeOnce && f.any;
    const recurrence = repeat === 'daily' ? { type: 'daily' } : repeat === 'weekly' ? { type: 'weekly', days: picked, any } : repeat === 'once' ? { type: 'once', date: start }
      : { type: 'custom', every: Math.max(1, f.every || 1), unit: f.unit, start, days: f.unit === 'week' ? picked : undefined, any };
    const raw = { name: f.name, emoji: f.emoji, points: f.points, assignees: f.assignees, recurrence, start, due_time: f.due || null, remind: f.remind, requires_approval: f.approval, active: f.active };
    const res = await act(d => {
      if (chore) { const old = d.chores.find(c => c.id === chore.id); if (!old) throw new L.ChoreError('That chore no longer exists', 'not_found'); Object.assign(old, L.cleanChore(raw, today, old)); }
      else d.chores.push(L.cleanChore(raw, today));
      return true;
    });
    if (res) onClose();
  };
  const remove = () => confirm('Delete this chore?', 'It disappears from every day. Points already earned stay.', async () => {
    if (chore && await act(d => { d.chores = d.chores.filter(c => c.id !== chore.id); return true; })) onClose();
  });

  return (
    <Sheet visible onClose={onClose} onBack={chore ? undefined : onBack} title={chore ? 'Edit chore' : 'New chore'} full>
      <Input label="Name" value={f.name ?? ''} onChangeText={name => set({ name })} placeholder="e.g. Feed the dog" maxLength={80} autoCapitalize="sentences" />
      <EmojiPicker value={f.emoji ?? ''} onChange={emoji => set({ emoji })} />
      <RoundStepper label="Points" value={f.points ?? 1} onChange={points => set({ points })} max={1000} />
      <Group label="Who does it">
        <PeopleChips people={people} value={f.assignees ?? []} onChange={assignees => set({ assignees })} all="Anyone" />
        <Hint>{(f.assignees ?? []).length ? 'Only these people can do it.' : 'Anyone in the family can do it.'}</Hint>
      </Group>
      <DateField label={repeat === 'once' ? 'Date' : 'Starts on'} value={start} onChange={v => set({ start: v })} />
      <Hint>{repeat === 'once' ? 'It only happens on this day.' : start > today ? 'It does not show up, or count as late, before this day.' : 'The first day it is due.'}</Hint>
      <Group label="Repeats">
        <Seg<Repeats> options={[['daily', 'Daily'], ['weekly', 'Weekly'], ['custom', 'Custom'], ['once', 'Once']]} value={repeat} onChange={setRepeat} />
        {byWeek ? (
          <Chips>
            {DAYS.map((d, i) => <HubChip key={d} label={d} on={days.includes(i)} onPress={() => set({ days: flip(days, i) })} />)}
            <HubChip label="Weekend job" on={!!f.any && same(days, WEEKENDS)} onPress={() => set({ days: [...WEEKENDS], any: true })} />
          </Chips>
        ) : null}
        {canBeOnce ? (
          <>
            <SwitchRow label="Once is enough, on any of these days" value={!!f.any} onChange={any => set({ any })} />
            <Hint>{f.any ? 'One job a week: doing it on any of these days finishes it. It is only late after the last of them.' : 'A separate job on each of these days.'}</Hint>
          </>
        ) : null}
        {repeat === 'custom' ? (
          <>
            <RoundStepper label="Every" value={f.every ?? 2} onChange={every => set({ every })} min={1} max={365} />
            <Seg<'day' | 'week' | 'month'> options={[['day', 'days'], ['week', 'weeks'], ['month', 'months']]} value={f.unit} onChange={unit => set({ unit })} />
            <Hint>Counting from {start === today ? 'today' : start}.</Hint>
          </>
        ) : null}
      </Group>
      <Group label="Due time" note="(optional)">
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <View style={{ width: 130 }}><Input a11y="Due time, 24 hour" value={f.due ?? ''} onChangeText={due => set({ due: formatTime(due) })} placeholder="17:30" keyboardType="number-pad" /></View>
          {f.due ? <LinkButton icon="close" label="Clear" onPress={() => set({ due: '' })} /> : null}
        </View>
      </Group>
      {f.due ? <SwitchRow label="Remind at this time" value={!!f.remind} onChange={remind => set({ remind })} /> : null}
      <SwitchRow label="An adult approves it before points are paid" value={!!f.approval} onChange={approval => set({ approval })} />
      {chore ? <SwitchRow label="Switched on" value={f.active !== false} onChange={active => set({ active })} /> : null}
      <Actions save="Save chore" onSave={save} onRemove={chore ? remove : undefined} />
    </Sheet>
  );
}

// ---- routine -------------------------------------------------------------------------------------------------------------
type StepDraft = { id?: string; text: string; emoji: string; days: number[] };

const daysLabel = (days: number[]) => (!days.length ? 'Every day' : same(days, WORKDAYS) ? 'Weekdays' : same(days, WEEKENDS) ? 'Weekends' : days.map(d => DAYS[d]).join(', '));

export function RoutineForm({ routine, onClose, template, onBack }: { routine: L.Routine | null | undefined; onClose(): void; template?: RoutineTemplate | null; onBack?: () => void }) {
  const t = useTheme();
  const { people } = useApp();
  const { act } = useActions();
  const [f, setF] = useState<any>({});
  const [steps, setSteps] = useState<StepDraft[]>([]);
  const [emojiFor, setEmojiFor] = useState<number | null>(null);
  const [daysFor, setDaysFor] = useState<number | null>(null);
  const set = (patch: Record<string, unknown>) => setF((x: any) => ({ ...x, ...patch }));

  useEffect(() => {
    if (routine === undefined) return;
    const from = routine ?? template;
    setF({ name: from?.name ?? '', emoji: from?.emoji ?? '☀️', kind: from?.kind ?? 'custom', points: from?.points ?? 3, assignees: routine?.assignees ?? [], active: routine?.active ?? true });
    setSteps(routine ? routine.steps.map(s => ({ ...s })) : template ? template.steps.map(s => ({ text: s.text, emoji: s.emoji, days: s.days ?? [] })) : [{ text: '', emoji: '', days: [] }]);
    setEmojiFor(null); setDaysFor(null);
  }, [routine, template]);
  if (routine === undefined) return null;

  const upd = (i: number, patch: Partial<StepDraft>) => setSteps(s => s.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const move = (i: number, d: number) => { setEmojiFor(null); setDaysFor(null); setSteps(s => { const n = [...s]; const j = i + d; if (j < 0 || j >= n.length) return s; [n[i], n[j]] = [n[j], n[i]]; return n; }); };
  const drop = (i: number) => { setEmojiFor(null); setDaysFor(null); setSteps(x => x.filter((_, j) => j !== i)); };
  const save = async () => {
    const raw = { name: f.name, emoji: f.emoji, kind: f.kind, points: f.points, assignees: f.assignees, active: f.active, steps };
    const res = await act(d => {
      if (routine) { const old = d.routines.find(r => r.id === routine.id); if (!old) throw new L.ChoreError('That routine no longer exists', 'not_found'); Object.assign(old, L.cleanRoutine(raw, old)); }
      else d.routines.push(L.cleanRoutine(raw));
      return true;
    });
    if (res) onClose();
  };
  const remove = () => confirm('Delete this routine?', 'Points already earned stay.', async () => {
    if (routine && await act(d => { d.routines = d.routines.filter(r => r.id !== routine.id); return true; })) onClose();
  });
  const stepButton = (icon: 'arrow-up' | 'arrow-down' | 'close', label: string, onPress: () => void) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
      style={({ pressed }) => ({ width: 34, height: 34, borderRadius: 17, borderWidth: 1, borderColor: t.border, backgroundColor: t.surface, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.7 : 1 })}>
      <MaterialCommunityIcons name={icon} size={17} color={t.text} />
    </Pressable>
  );

  return (
    <Sheet visible onClose={onClose} onBack={routine ? undefined : onBack} title={routine ? 'Edit routine' : 'New routine'} full>
      <Input label="Name" value={f.name ?? ''} onChangeText={name => set({ name })} maxLength={60} autoCapitalize="sentences" />
      <EmojiPicker value={f.emoji ?? ''} onChange={emoji => set({ emoji })} quick={['☀️', '🌙', '🎒', '🧼', '🪥', '🛏️', '🥣', '📚']} />
      <Group label="Kind">
        <Seg<'morning' | 'evening' | 'custom'> options={[['morning', 'Morning'], ['evening', 'Evening'], ['custom', 'Other']]} value={f.kind} onChange={kind => set({ kind })} />
      </Group>
      <RoundStepper label="Points when finished" value={f.points ?? 3} onChange={points => set({ points })} max={1000} />
      <Group label="Who does it">
        <PeopleChips people={people} value={f.assignees ?? []} onChange={assignees => set({ assignees })} all="Anyone" />
      </Group>
      <Group label="Steps">
        <Hint>Each step can be for certain days, like packing the school bag on school days only.</Hint>
        {steps.map((s, i) => (
          <View key={i} style={{ borderWidth: 1, borderColor: t.border, backgroundColor: t.surface2, borderRadius: 16, padding: 8, gap: 6 }}>
            <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
              <Pressable accessibilityRole="button" accessibilityLabel={`Emoji for step ${i + 1}`} onPress={() => setEmojiFor(emojiFor === i ? null : i)}
                style={{ width: 44, height: 44, borderRadius: 12, borderWidth: 1, borderColor: emojiFor === i ? t.accent : t.border, backgroundColor: t.surface, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ fontSize: 22 }}>{s.emoji || '🙂'}</Text>
              </Pressable>
              <View style={{ flex: 1 }}><Input a11y={`Step ${i + 1}`} value={s.text} onChangeText={text => upd(i, { text })} placeholder={`Step ${i + 1}`} maxLength={60} autoCapitalize="sentences" /></View>
              {stepButton('arrow-up', 'Move up', () => move(i, -1))}
              {stepButton('arrow-down', 'Move down', () => move(i, 1))}
              {stepButton('close', 'Remove step', () => drop(i))}
            </View>
            {emojiFor === i ? <EmojiPicker label="Step emoji" value={s.emoji} onChange={emoji => { upd(i, { emoji }); setEmojiFor(null); }} quick={['👕', '🥣', '🪥', '🎒', '🧼', '📚', '🛏️', '👟']} /> : null}
            <Pressable accessibilityRole="button" accessibilityState={{ expanded: daysFor === i }} onPress={() => setDaysFor(daysFor === i ? null : i)}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 6, padding: 4, alignSelf: 'flex-start' }}>
              <MaterialCommunityIcons name="calendar-week" size={16} color={s.days.length ? t.accent : t.muted} />
              <Text style={{ color: s.days.length ? t.accent : t.muted, fontWeight: '700', fontSize: 12.5 }}>{daysLabel(s.days)}</Text>
              <MaterialCommunityIcons name={daysFor === i ? 'chevron-up' : 'chevron-down'} size={16} color={s.days.length ? t.accent : t.muted} />
            </Pressable>
            {daysFor === i ? (
              <>
                <Chips>
                  <HubChip label="Every day" on={!s.days.length} onPress={() => upd(i, { days: [] })} />
                  <HubChip label="Weekdays" on={same(s.days, WORKDAYS)} onPress={() => upd(i, { days: [...WORKDAYS] })} />
                  <HubChip label="Weekends" on={same(s.days, WEEKENDS)} onPress={() => upd(i, { days: [...WEEKENDS] })} />
                </Chips>
                <Chips>{DAYS.map((d, k) => <HubChip key={d} label={d} on={s.days.includes(k)} onPress={() => upd(i, { days: flip(s.days, k) })} />)}</Chips>
              </>
            ) : null}
          </View>
        ))}
        <LinkButton icon="plus" label="Add a step" onPress={() => setSteps(s => [...s, { text: '', emoji: '', days: [] }])} />
      </Group>
      {routine ? <SwitchRow label="Switched on" value={f.active !== false} onChange={active => set({ active })} /> : null}
      <Actions save="Save routine" onSave={save} onRemove={routine ? remove : undefined} />
    </Sheet>
  );
}

// ---- reward --------------------------------------------------------------------------------------------------------------
export function RewardForm({ reward, onClose, onBack }: { reward: L.Reward | null | undefined; onClose(): void; onBack?: () => void }) {
  const { act } = useActions();
  const [f, setF] = useState<any>({});
  const set = (patch: Record<string, unknown>) => setF((x: any) => ({ ...x, ...patch }));
  useEffect(() => { if (reward !== undefined) setF({ name: reward?.name ?? '', emoji: reward?.emoji ?? '🎁', cost: reward?.cost ?? 20, active: reward?.active ?? true }); }, [reward]);
  if (reward === undefined) return null;
  const save = async () => {
    const res = await act(d => {
      if (reward) { const old = d.rewards.find(r => r.id === reward.id); if (!old) throw new L.ChoreError('That reward no longer exists', 'not_found'); Object.assign(old, L.cleanReward(f, old)); }
      else d.rewards.push(L.cleanReward(f));
      return true;
    });
    if (res) onClose();
  };
  const remove = () => confirm('Remove this reward?', 'Points already spent stay spent.', async () => {
    if (reward && await act(d => { d.rewards = d.rewards.filter(r => r.id !== reward.id); return true; })) onClose();
  }, 'Remove');
  return (
    <Sheet visible onClose={onClose} onBack={reward ? undefined : onBack} title={reward ? 'Edit reward' : 'New reward'} full>
      <Input label="Name" value={f.name ?? ''} onChangeText={name => set({ name })} placeholder="e.g. Ice cream treat" maxLength={60} autoCapitalize="sentences" />
      <EmojiPicker value={f.emoji ?? ''} onChange={emoji => set({ emoji })} quick={['🍦', '📺', '🎮', '🍕', '🎬', '🧸', '🍿', '🎁']} />
      <RoundStepper label="Costs" value={f.cost ?? 20} onChange={cost => set({ cost })} min={1} max={100000} step={5} suffix="★ points" />
      <SwitchRow label="Available to ask for" value={f.active !== false} onChange={active => set({ active })} />
      <Actions save="Save reward" onSave={save} remove="Remove" onRemove={reward ? remove : undefined} />
    </Sheet>
  );
}

// ---- give or take points -------------------------------------------------------------------------------------------------
export function AdjustForm({ personId, onClose }: { personId: string | null; onClose(): void }) {
  const { people } = useApp();
  const { act } = useActions();
  const [points, setPoints] = useState('');
  const [reason, setReason] = useState('');
  const person = people.find(p => p.id === personId);
  useEffect(() => { setPoints(''); setReason(''); }, [personId]);
  if (!person) return null;
  const save = async () => {
    const n = Number(points.trim());
    if (!points.trim() || !Number.isInteger(n) || !n) { Alert.alert('Enter how many points, like 5 or -10'); return; }
    if (await act((d, _a, now) => { L.adjustPoints(d, person.id, n, reason, now); return true; })) onClose();
  };
  return (
    <Sheet visible onClose={onClose} title={`Points for ${displayName(person)}`}>
      <Hint>Add points as a reward bonus, or take some away when they are spent. Use a minus sign to take points away.</Hint>
      <Input label="Points" value={points} onChangeText={setPoints} placeholder="e.g. 5 or -10" keyboardType="numeric" maxLength={6} />
      <Input label="Reason" value={reason} onChangeText={setReason} placeholder="e.g. Ice cream" maxLength={60} autoCapitalize="sentences" />
      <Actions save="Save" onSave={save} />
    </Sheet>
  );
}

// ---- pocket money ----------------------------------------------------------------------------------------------------------
export function PocketForm({ personId, onClose }: { personId: string | null; onClose(): void }) {
  const { people, choresData, today } = useApp();
  const { act } = useActions();
  const [f, setF] = useState<any>({});
  const set = (patch: Record<string, unknown>) => setF((x: any) => ({ ...x, ...patch }));
  const person = people.find(p => p.id === personId);
  useEffect(() => {
    if (!personId) return;
    const c = choresData.pocket[personId];
    setF({ enabled: c?.enabled ?? false, period: c?.period ?? 'week', points: c?.points ?? 20, amount: centsText(c?.amount ?? 500), account: c?.account ?? 'bank' });
  }, [personId, choresData]);
  if (!person) return null;
  const period: 'week' | 'month' = f.period ?? 'week';
  const save = async () => {
    const amount = toCents(f.amount ?? '');
    if (amount === null) { Alert.alert('Enter the amount like 5 or 5.50'); return; }
    if (await act(d => { d.pocket[person.id] = L.cleanPocket({ ...f, amount }, d.pocket[person.id], today); return true; })) onClose();
  };
  return (
    <Sheet visible onClose={onClose} title={`Pocket money for ${displayName(person)}`} full>
      <SwitchRow label="Pay pocket money" value={!!f.enabled} onChange={enabled => set({ enabled })} />
      <Group label="Paid every"><Seg<'week' | 'month'> options={[['week', 'Week'], ['month', 'Month']]} value={period} onChange={v => set({ period: v })} /></Group>
      <RoundStepper label={`Points they need to earn each ${period}`} value={f.points ?? 20} onChange={points => set({ points })} min={1} step={5} suffix="★" />
      <Input label="Pocket money amount" value={f.amount ?? ''} onChangeText={amount => set({ amount })} keyboardType="decimal-pad" placeholder="5.00" />
      <Group label="Pay it into"><Seg<'cash' | 'bank'> options={[['cash', '💵 Cash'], ['bank', '🏦 Bank']]} value={f.account} onChange={account => set({ account })} /></Group>
      <Hint>It starts with the next full {period}, so nothing is paid for the days already gone. Chores and routines count; bonuses do not.</Hint>
      <Actions save="Save" onSave={save} />
    </Sheet>
  );
}
