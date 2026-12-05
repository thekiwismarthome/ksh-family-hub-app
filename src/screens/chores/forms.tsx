import { useEffect, useState } from 'react';
import { Alert, View } from 'react-native';
import { Body, Button, Chip, Field, Label, Sheet, Stepper, Toggle } from '@/components/ui';
import { EmojiPicker } from '@/components/emoji-picker';
import * as L from '@/core/chores-logic';
import type { ChoreTemplate, RoutineTemplate } from '@/core/hub-lists.generated';
import { addDays } from '@/core/dates';
import { displayName, type Person } from '@/core/people';
import { useApp } from '@/data/app-context';
import { useTheme } from '@/theme/theme';
import { dayLabel, formatTime } from '@/core/chores-view';
import { money, useActions } from './actions';
import { Text } from '@/components/text';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function PeoplePicker({ people, value, onChange, anyoneHint }: { people: Person[]; value: string[]; onChange(v: string[]): void; anyoneHint?: string }) {
  const toggle = (id: string) => onChange(value.includes(id) ? value.filter(x => x !== id) : [...value, id]);
  return (
    <View style={{ gap: 8 }}>
      <Label>Who is it for?</Label>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Chip label="Anyone" on={!value.length} onPress={() => onChange([])} />
        {people.map(p => <Chip key={p.id} label={displayName(p)} person={p} on={value.includes(p.id)} color={p.color} onPress={() => toggle(p.id)} />)}
      </View>
      {anyoneHint ? <Body muted style={{ fontSize: 12, lineHeight: 16 }}>{anyoneHint}</Body> : null}
    </View>
  );
}

function SaveBar({ onSave, onCancel, onDelete, busy }: { onSave(): void; onCancel(): void; onDelete?: () => void; busy?: boolean }) {
  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Button kind="quiet" label="Cancel" onPress={onCancel} style={{ flex: 1 }} />
        <Button label="Save" onPress={onSave} disabled={busy} style={{ flex: 1 }} />
      </View>
      {onDelete ? <Button kind="danger" label="Delete" onPress={onDelete} /> : null}
    </View>
  );
}

const confirm = (title: string, message: string, onYes: () => void) =>
  Alert.alert(title, message, [{ text: 'Keep', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: onYes }]);

// ---- chore ---------------------------------------------------------------------------------------------------------------
/** `template` fills in a new chore picked from the ready-made list. */
export function ChoreForm({ chore, onClose, template }: { chore: L.Chore | null | undefined; onClose(): void; template?: ChoreTemplate | null }) {
  const t = useTheme();
  const { people, today } = useApp();
  const { act } = useActions();
  const visible = chore !== undefined;
  const [f, setF] = useState<any>({});
  const [repeat, setRepeat] = useState<'daily' | 'weekly' | 'once' | 'custom'>('daily');
  const [error, setError] = useState<string | null>(null);
  const set = (patch: Record<string, unknown>) => setF((x: any) => ({ ...x, ...patch }));

  useEffect(() => {
    if (chore === undefined) return;
    setError(null);
    const rec: any = chore?.recurrence ?? template?.recurrence ?? { type: 'daily' };
    setRepeat(rec.type);
    setF({
      name: chore?.name ?? template?.name ?? '', emoji: chore?.emoji ?? template?.emoji ?? '✅', points: chore?.points ?? template?.points ?? 1, assignees: chore?.assignees ?? [],
      days: rec.type === 'weekly' ? rec.days : [], onceDate: rec.type === 'once' ? rec.date : today,
      any: !!rec.any, every: rec.type === 'custom' ? rec.every : 2, unit: rec.type === 'custom' ? rec.unit : 'week',
      due: chore?.due_time ?? '', remind: chore?.remind ?? true, approval: chore?.requires_approval ?? true, active: chore?.active ?? true,
    });
  }, [chore, today, template]);
  if (!visible) return null;

  const save = async () => {
    const recurrence = repeat === 'daily' ? { type: 'daily' } : repeat === 'weekly' ? { type: 'weekly', days: f.days, any: f.any } : repeat === 'once' ? { type: 'once', date: f.onceDate }
      : { type: 'custom', every: f.every, unit: f.unit, start: today, days: f.unit === 'week' ? (f.days.length ? f.days : undefined) : undefined, any: f.unit === 'week' && f.any };
    const raw = { name: f.name, emoji: f.emoji, points: f.points, assignees: f.assignees, recurrence, due_time: f.due || null, remind: f.remind, requires_approval: f.approval, active: f.active };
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
    <Sheet visible onClose={onClose} title={chore ? 'Edit chore' : 'New chore'} full>
      <Field label="Name" value={f.name ?? ''} onChangeText={name => set({ name })} placeholder="e.g. Make your bed" maxLength={80} autoCapitalize="sentences" />
      <EmojiPicker value={f.emoji ?? ''} onChange={emoji => set({ emoji })} />
      <Stepper label="Points" value={f.points ?? 1} onChange={points => set({ points })} max={1000} />
      <PeoplePicker people={people} value={f.assignees ?? []} onChange={assignees => set({ assignees })} />
      <View style={{ gap: 8 }}>
        <Label>Repeats</Label>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {([['daily', 'Every day'], ['weekly', 'Some days'], ['once', 'Once'], ['custom', 'Every few…']] as const).map(([id, label]) => <Chip key={id} label={label} on={repeat === id} onPress={() => setRepeat(id)} />)}
        </View>
        {(repeat === 'weekly' || (repeat === 'custom' && f.unit === 'week')) ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {DAYS.map((d, i) => <Chip key={d} label={d} on={(f.days ?? []).includes(i)} onPress={() => set({ days: (f.days ?? []).includes(i) ? f.days.filter((x: number) => x !== i) : [...(f.days ?? []), i].sort() })} />)}
            <Chip label="Weekend job" on={!!f.any && String(f.days) === '5,6'} onPress={() => set({ days: [5, 6], any: true })} />
          </View>
        ) : null}
        {(repeat === 'weekly' || (repeat === 'custom' && f.unit === 'week')) && (f.days ?? []).length > 1 ? (
          <Toggle label="Once is enough, on any of these days" value={!!f.any} onChange={any => set({ any })} />
        ) : null}
        {repeat === 'once' ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Button kind="quiet" label="‹" onPress={() => set({ onceDate: addDays(f.onceDate, -1) })} />
            <Text style={{ flex: 1, textAlign: 'center', color: t.text, fontWeight: '800', fontSize: 16 }}>{dayLabel(f.onceDate, today)}</Text>
            <Button kind="quiet" label="›" onPress={() => set({ onceDate: addDays(f.onceDate, 1) })} />
          </View>
        ) : null}
        {repeat === 'custom' ? (
          <View style={{ gap: 10 }}>
            <Stepper label="Every" value={f.every ?? 2} onChange={every => set({ every })} min={1} max={365} />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {(['day', 'week', 'month'] as const).map(u => <Chip key={u} label={`${u}s`} on={f.unit === u} onPress={() => set({ unit: u })} />)}
            </View>
          </View>
        ) : null}
      </View>
      <Field label="Due at (optional, 24 hour, e.g. 17:30)" value={f.due ?? ''} onChangeText={due => set({ due: formatTime(due) })} placeholder="17:30" keyboardType="number-pad" />
      <Toggle label="Remind at that time" value={!!f.remind && !!f.due} onChange={remind => set({ remind })} hint="Needs a due time" />
      <Toggle label="A grown-up checks it" value={!!f.approval} onChange={approval => set({ approval })} hint="Points are given once it is checked" />
      {chore ? <Toggle label="Switched on" value={f.active !== false} onChange={active => set({ active })} /> : null}
      {error ? <Text style={{ color: '#e5484d', fontWeight: '700' }}>{error}</Text> : null}
      <SaveBar onSave={save} onCancel={onClose} onDelete={chore ? remove : undefined} />
    </Sheet>
  );
}

// ---- routine -------------------------------------------------------------------------------------------------------------
type StepDraft = { id?: string; text: string; emoji: string; days: number[] };

export function RoutineForm({ routine, onClose, template }: { routine: L.Routine | null | undefined; onClose(): void; template?: RoutineTemplate | null }) {
  const { people } = useApp();
  const { act } = useActions();
  const [f, setF] = useState<any>({});
  const [steps, setSteps] = useState<StepDraft[]>([]);
  const [open, setOpen] = useState<number | null>(null);
  const set = (patch: Record<string, unknown>) => setF((x: any) => ({ ...x, ...patch }));

  useEffect(() => {
    if (routine === undefined) return;
    const from = routine ?? template;
    setF({ name: from?.name ?? '', emoji: from?.emoji ?? '☀️', kind: from?.kind ?? 'morning', points: from?.points ?? 3, assignees: routine?.assignees ?? [], active: routine?.active ?? true });
    setSteps(routine ? routine.steps.map(s => ({ ...s })) : template ? template.steps.map(s => ({ text: s.text, emoji: s.emoji, days: s.days ?? [] })) : [{ text: '', emoji: '', days: [] }]);
    setOpen(null);
  }, [routine, template]);
  if (routine === undefined) return null;

  const upd = (i: number, patch: Partial<StepDraft>) => setSteps(s => s.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const move = (i: number, d: number) => setSteps(s => { const n = [...s]; const j = i + d; if (j < 0 || j >= n.length) return s; [n[i], n[j]] = [n[j], n[i]]; return n; });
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

  return (
    <Sheet visible onClose={onClose} title={routine ? 'Edit routine' : 'New routine'} full>
      <Field label="Name" value={f.name ?? ''} onChangeText={name => set({ name })} placeholder="e.g. Morning routine" maxLength={60} />
      <EmojiPicker value={f.emoji ?? ''} onChange={emoji => set({ emoji })} quick={['☀️', '🌙', '🎒', '🧼', '🪥', '🛏️', '🥣', '📚']} />
      <View style={{ gap: 8 }}>
        <Label>When</Label>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {(['morning', 'evening', 'custom'] as const).map(k => <Chip key={k} label={k === 'custom' ? 'Any time' : k === 'morning' ? 'Morning' : 'Evening'} on={f.kind === k} onPress={() => set({ kind: k })} />)}
        </View>
      </View>
      <Stepper label="Points for finishing every step" value={f.points ?? 3} onChange={points => set({ points })} max={1000} />
      <PeoplePicker people={people} value={f.assignees ?? []} onChange={assignees => set({ assignees })} />
      <View style={{ gap: 10 }}>
        <Label>Steps (in order)</Label>
        {steps.map((s, i) => (
          <View key={i} style={{ gap: 8 }}>
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
              <View style={{ flex: 1 }}><Field label={`Step ${i + 1}`} value={s.text} onChangeText={text => upd(i, { text })} placeholder="e.g. Brush teeth" maxLength={60} /></View>
              <Button kind="quiet" label="↑" onPress={() => move(i, -1)} /><Button kind="quiet" label="↓" onPress={() => move(i, 1)} />
              <Button kind="quiet" label="✕" onPress={() => setSteps(x => x.filter((_, j) => j !== i))} />
            </View>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Chip label={`${s.emoji || '🙂'} Emoji`} on={open === i} onPress={() => setOpen(open === i ? null : i)} />
              <Chip label={s.days.length ? s.days.map(d => DAYS[d]).join(' ') : 'Every day'} on={false} onPress={() => upd(i, { days: s.days.length ? [] : [0, 1, 2, 3, 4] })} />
            </View>
            {open === i ? <EmojiPicker label="Step emoji" value={s.emoji} onChange={emoji => { upd(i, { emoji }); setOpen(null); }} quick={['👕', '🥣', '🪥', '🎒', '🧼', '📚', '🛏️', '👟']} /> : null}
            {s.days.length ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {DAYS.map((d, k) => <Chip key={d} label={d} on={s.days.includes(k)} onPress={() => upd(i, { days: s.days.includes(k) ? s.days.filter(x => x !== k) : [...s.days, k].sort() })} />)}
              </View>
            ) : null}
          </View>
        ))}
        <Button kind="quiet" label="Add a step" onPress={() => setSteps(s => [...s, { text: '', emoji: '', days: [] }])} />
      </View>
      {routine ? <Toggle label="Switched on" value={f.active !== false} onChange={active => set({ active })} /> : null}
      <SaveBar onSave={save} onCancel={onClose} onDelete={routine ? remove : undefined} />
    </Sheet>
  );
}

// ---- reward --------------------------------------------------------------------------------------------------------------
export function RewardForm({ reward, onClose }: { reward: L.Reward | null | undefined; onClose(): void }) {
  const { act } = useActions();
  const [f, setF] = useState<any>({});
  const set = (patch: Record<string, unknown>) => setF((x: any) => ({ ...x, ...patch }));
  useEffect(() => { if (reward !== undefined) setF({ name: reward?.name ?? '', emoji: reward?.emoji ?? '🎁', cost: reward?.cost ?? 10, active: reward?.active ?? true }); }, [reward]);
  if (reward === undefined) return null;
  const save = async () => {
    const res = await act(d => {
      if (reward) { const old = d.rewards.find(r => r.id === reward.id); if (!old) throw new L.ChoreError('That reward no longer exists', 'not_found'); Object.assign(old, L.cleanReward(f, old)); }
      else d.rewards.push(L.cleanReward(f));
      return true;
    });
    if (res) onClose();
  };
  const remove = () => confirm('Delete this reward?', 'Points already spent stay spent.', async () => {
    if (reward && await act(d => { d.rewards = d.rewards.filter(r => r.id !== reward.id); return true; })) onClose();
  });
  return (
    <Sheet visible onClose={onClose} title={reward ? 'Edit reward' : 'New reward'} full>
      <Field label="Name" value={f.name ?? ''} onChangeText={name => set({ name })} placeholder="e.g. Ice cream" maxLength={60} />
      <EmojiPicker value={f.emoji ?? ''} onChange={emoji => set({ emoji })} quick={['🍦', '📺', '🎮', '🍕', '🎬', '🧸', '🍿', '🎁']} />
      <Stepper label="Costs (points)" value={f.cost ?? 10} onChange={cost => set({ cost })} min={1} max={100000} step={5} />
      {reward ? <Toggle label="Available" value={f.active !== false} onChange={active => set({ active })} /> : null}
      <SaveBar onSave={save} onCancel={onClose} onDelete={reward ? remove : undefined} />
    </Sheet>
  );
}

// ---- give or take points -------------------------------------------------------------------------------------------------
export function AdjustForm({ personId, onClose }: { personId: string | null; onClose(): void }) {
  const { people } = useApp();
  const { act } = useActions();
  const [points, setPoints] = useState(5);
  const [reason, setReason] = useState('');
  const person = people.find(p => p.id === personId);
  useEffect(() => { setPoints(5); setReason(''); }, [personId]);
  if (!person) return null;
  const apply = async (sign: 1 | -1) => {
    if (await act((d, _a, now) => { L.adjustPoints(d, person.id, sign * points, reason, now); return true; })) onClose();
  };
  return (
    <Sheet visible onClose={onClose} title={`Points for ${displayName(person)}`}>
      <Stepper label="How many" value={points} onChange={setPoints} min={1} max={1000} step={5} />
      <Field label="Why (optional)" value={reason} onChangeText={setReason} placeholder="e.g. Helped with the garden" maxLength={60} />
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Button label={`Give ${points}`} onPress={() => apply(1)} style={{ flex: 1 }} />
        <Button kind="quiet" label={`Take away ${points}`} onPress={() => apply(-1)} style={{ flex: 1 }} />
      </View>
      <Button kind="quiet" label="Cancel" onPress={onClose} />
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
    setF({ enabled: c?.enabled ?? false, period: c?.period ?? 'week', points: c?.points ?? 20, amount: c?.amount ?? 500, account: c?.account ?? 'bank' });
  }, [personId, choresData]);
  if (!person) return null;
  const save = async () => { if (await act(d => { d.pocket[person.id] = L.cleanPocket(f, d.pocket[person.id], today); return true; })) onClose(); };
  return (
    <Sheet visible onClose={onClose} title={`Pocket money for ${displayName(person)}`}>
      <Body muted>Earn enough points in a week or month and the amount is theirs. It starts from the next full {f.period}, so nothing is paid backwards.</Body>
      <Toggle label="Pocket money is on" value={!!f.enabled} onChange={enabled => set({ enabled })} />
      <View style={{ gap: 8 }}><Label>Paid</Label>
        <View style={{ flexDirection: 'row', gap: 8 }}>{(['week', 'month'] as const).map(p => <Chip key={p} label={p === 'week' ? 'Every week' : 'Every month'} on={f.period === p} onPress={() => set({ period: p })} />)}</View></View>
      <Stepper label={`Points to earn each ${f.period ?? 'week'}`} value={f.points ?? 20} onChange={points => set({ points })} min={1} max={100000} step={5} />
      <Stepper label={`Amount (${money(f.amount ?? 0)})`} value={f.amount ?? 0} onChange={amount => set({ amount })} min={0} max={10_000_000} step={50} />
      <View style={{ gap: 8 }}><Label>Paid into</Label>
        <View style={{ flexDirection: 'row', gap: 8 }}>{(['cash', 'bank'] as const).map(a => <Chip key={a} label={a === 'cash' ? 'Cash' : 'Bank'} on={f.account === a} onPress={() => set({ account: a })} />)}</View></View>
      <SaveBar onSave={save} onCancel={onClose} />
    </Sheet>
  );
}
