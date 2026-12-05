import { useEffect, useState } from 'react';
import { Alert, View } from 'react-native';
import { Body, Button, Chip, Faces, Field, Label, Sheet, Stepper, Toggle } from '@/components/ui';
import { EmojiPicker } from '@/components/emoji-picker';
import { CATEGORIES, type CalEvent, type Occurrence } from '@/core/calendar-logic';
import { CATEGORY_COLOURS, CATEGORY_LABELS, REMIND_CHOICES, WEEKDAYS, remindText, shiftDay, spanText, timeText } from '@/core/calendar-view';
import { DatePick, longDay } from '@/components/date-pick';
import { formatTime } from '@/core/chores-view';
import { displayName } from '@/core/people';
import { useApp } from '@/data/app-context';
import { useTheme } from '@/theme/theme';
import { useCalendarActions } from './actions';
import { Text } from '@/components/text';

const EVENT_ICONS = ['📌', '🏫', '⚽', '🦷', '🎂', '🎉', '🏊', '🛒', '✈️', '🎭', '📚', '🏥'];
type Repeating = 'none' | 'daily' | 'weekly' | 'custom' | 'yearly';

const confirm = (title: string, message: string, onYes: () => void) =>
  Alert.alert(title, message, [{ text: 'Keep', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: onYes }]);

/** Make an event (event is null, `day` is where it starts) or change one. `undefined` keeps the sheet closed. */
export function EventForm({ event, day, onClose }: { event: CalEvent | null | undefined; day: string; onClose(): void }) {
  const { people } = useApp();
  const { add, update, remove } = useCalendarActions();
  const [f, setF] = useState<any>({});
  const [repeat, setRepeat] = useState<Repeating>('none');
  const set = (patch: Record<string, unknown>) => setF((x: any) => ({ ...x, ...patch }));

  useEffect(() => {
    if (event === undefined) return;
    const rep: any = event?.repeat ?? { type: 'none' };
    setRepeat(rep.type);
    setF({
      title: event?.title ?? '', emoji: event?.emoji ?? '📌', category: event?.category ?? 'other', people: event?.people ?? [],
      date: event?.date ?? day, several: !!event?.end_date, endDate: event?.end_date ?? event?.date ?? day,
      allDay: event?.all_day ?? true, start: event?.start_time ?? '', end: event?.end_time ?? '',
      days: rep.days ?? [], every: rep.every ?? 2, unit: rep.unit ?? 'week', until: rep.until,
      location: event?.location ?? '', notes: event?.notes ?? '', remind: event?.remind ?? null,
    });
  }, [event, day]);
  if (event === undefined) return null;

  const save = async () => {
    const rep: Record<string, unknown> = { type: repeat };
    if (repeat === 'weekly' || (repeat === 'custom' && f.unit === 'week')) rep.days = f.days;
    if (repeat === 'custom') { rep.every = f.every; rep.unit = f.unit; }
    if (repeat !== 'none' && f.until) rep.until = f.until;
    const raw = {
      title: f.title, emoji: f.emoji, category: f.category, people: f.people, date: f.date,
      end_date: repeat === 'none' && f.several ? f.endDate : null, all_day: f.allDay,
      start_time: f.allDay ? null : f.start, end_time: f.allDay ? null : f.end || null, repeat: rep,
      location: f.location, notes: f.notes, remind: f.remind,
    };
    const res = event ? await update(event.id, raw) : await add(raw);
    if (res) onClose();
  };

  return (
    <Sheet visible onClose={onClose} title={event ? 'Change event' : 'New event'} full>
      <Field label="Title" value={f.title ?? ''} onChangeText={title => set({ title })} placeholder="e.g. Dentist, School trip" maxLength={80} autoCapitalize="sentences" />
      <EmojiPicker value={f.emoji ?? ''} onChange={emoji => set({ emoji })} quick={EVENT_ICONS} />
      <View style={{ gap: 8 }}>
        <Label>Kind</Label>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {CATEGORIES.map(c => <Chip key={c} label={CATEGORY_LABELS[c]} on={f.category === c} color={CATEGORY_COLOURS[c]} onPress={() => set({ category: c })} />)}
        </View>
      </View>
      <DatePick label={repeat === 'none' ? 'Starts' : 'First day'} value={f.date ?? day} onChange={date => set({ date, endDate: f.endDate < date ? date : f.endDate })} />
      <Toggle label="All day" value={!!f.allDay} onChange={allDay => set({ allDay })} />
      {!f.allDay ? (
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <View style={{ flex: 1 }}><Field label="Starts at" value={f.start ?? ''} onChangeText={v => set({ start: formatTime(v) })} placeholder="15:30" keyboardType="number-pad" /></View>
          <View style={{ flex: 1 }}><Field label="Ends at (optional)" value={f.end ?? ''} onChangeText={v => set({ end: formatTime(v) })} placeholder="16:30" keyboardType="number-pad" /></View>
        </View>
      ) : null}
      <View style={{ gap: 8 }}>
        <Label>Repeats</Label>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {([['none', 'Never'], ['daily', 'Every day'], ['weekly', 'Some days'], ['custom', 'Every few…'], ['yearly', 'Every year']] as const).map(([id, label]) => <Chip key={id} label={label} on={repeat === id} onPress={() => setRepeat(id)} />)}
        </View>
        {(repeat === 'weekly' || (repeat === 'custom' && f.unit === 'week')) ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {WEEKDAYS.map((d, i) => <Chip key={d} label={d} on={(f.days ?? []).includes(i)} onPress={() => set({ days: (f.days ?? []).includes(i) ? f.days.filter((x: number) => x !== i) : [...(f.days ?? []), i].sort() })} />)}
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
        {repeat !== 'none' ? (
          <>
            <Toggle label="Stops on a date" value={!!f.until} onChange={on => set({ until: on ? shiftDay(f.date, 'month', 3) : undefined })} />
            {f.until ? <DatePick label="Last day" value={f.until} onChange={until => set({ until })} /> : null}
          </>
        ) : null}
      </View>
      {repeat === 'none' ? (
        <>
          <Toggle label="Lasts several days" value={!!f.several} onChange={several => set({ several })} />
          {f.several ? <DatePick label="Last day" value={f.endDate ?? f.date} onChange={endDate => set({ endDate })} /> : null}
        </>
      ) : null}
      <View style={{ gap: 8 }}>
        <Label>Who is it for?</Label>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <Chip label="Everyone" on={!(f.people ?? []).length} onPress={() => set({ people: [] })} />
          {people.map(p => <Chip key={p.id} label={displayName(p)} person={p} on={(f.people ?? []).includes(p.id)} color={p.color}
            onPress={() => set({ people: (f.people ?? []).includes(p.id) ? f.people.filter((x: string) => x !== p.id) : [...(f.people ?? []), p.id] })} />)}
        </View>
      </View>
      <Field label="Where (optional)" value={f.location ?? ''} onChangeText={location => set({ location })} maxLength={100} autoCapitalize="sentences" />
      <Field label="Notes (optional)" value={f.notes ?? ''} onChangeText={notes => set({ notes })} maxLength={300} multiline autoCapitalize="sentences" />
      <View style={{ gap: 8 }}>
        <Label>Remind me</Label>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {REMIND_CHOICES.map(r => <Chip key={String(r.minutes)} label={r.label} on={f.remind === r.minutes} onPress={() => set({ remind: r.minutes })} />)}
        </View>
        <Body muted style={{ fontSize: 12, lineHeight: 16 }}>{f.remind === null || f.remind === undefined ? '' : `${remindText(f.remind)}${f.allDay ? ' (all day events remind at 8:00)' : ''}`}</Body>
      </View>
      <View style={{ gap: 10 }}>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button kind="quiet" label="Cancel" onPress={onClose} style={{ flex: 1 }} />
          <Button label="Save" onPress={save} style={{ flex: 1 }} />
        </View>
        {event ? <Button kind="danger" label="Delete" onPress={() => confirm('Delete this event?', event.repeat.type === 'none' ? event.title : `"${event.title}" and every time it repeats.`, async () => { if (await remove(event.id)) onClose(); })} /> : null}
      </View>
    </Sheet>
  );
}

/** What an event is, for people who cannot change it. `null` keeps the sheet closed. */
export function EventDetail({ occ, onClose }: { occ: Occurrence | null; onClose(): void }) {
  const { people } = useApp();
  const t = useTheme();
  if (!occ) return null;
  const who = people.filter(p => occ.people.includes(p.id));
  const rows = [
    [`${longDay(occ.occurs)}`, spanText(occ)], [timeText(occ), ''], [occ.location, ''], [occ.notes, ''],
    [occ.remind !== null ? remindText(occ.remind) : '', ''],
  ].filter(([a]) => a);
  return (
    <Sheet visible onClose={onClose} title={`${occ.emoji} ${occ.title}`}>
      <View style={{ gap: 6 }}>
        <Text style={{ color: CATEGORY_COLOURS[occ.category], fontWeight: '800' }}>{CATEGORY_LABELS[occ.category]}</Text>
        {rows.map(([a, b], i) => <Body key={i}>{a}{b ? ` · ${b}` : ''}</Body>)}
        {who.length ? <View style={{ marginTop: 6 }}><Faces people={who} size={30} /></View> : <Body muted>Everyone</Body>}
      </View>
      <Button kind="quiet" label="Close" onPress={onClose} />
      <Text style={{ color: t.muted, fontSize: 12 }}>Only a grown-up can change the calendar.</Text>
    </Sheet>
  );
}
