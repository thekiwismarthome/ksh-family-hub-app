import { useEffect, useState } from 'react';
import { Alert, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Sheet } from '@/components/ui';
import { EmojiPicker } from '@/components/emoji-picker';
import { Actions, Chips, DateField, Group, Hint, HubChip, Input, PeopleChips, RoundStepper, Seg, Select, SwitchRow } from '@/components/hub-form';
import { CATEGORIES, type CalEvent, type Category, type Repeat } from '@/core/calendar-logic';
import { CATEGORY_EMOJI, CATEGORY_LABELS, REMIND_CHOICES, WEEKDAYS, remindText, spanText, timeText, type Entry } from '@/core/calendar-view';
import { dayLabel, formatTime } from '@/core/chores-view';
import { weekday } from '@/core/dates';
import { useApp } from '@/data/app-context';
import { useTheme } from '@/theme/theme';
import { Primary } from '@/screens/chores/hub-bits';
import { useCalendarActions } from './actions';
import { entryInfo } from './rows';
import { Text } from '@/components/text';

const EVENT_EMOJIS = ['🎒', '📚', '⚽', '🏉', '🏊', '🎾', '🎹', '🎨', '🩰', '🦷', '🩺', '💉', '🔔', '🎂', '🎁', '🎉', '✈️', '🏖️', '🚗', '🛒', '👨‍👩‍👧', '🐶', '📌', '📞'];
type Kind = 'none' | 'daily' | 'weekly' | 'monthly' | 'yearly' | 'custom';
const KINDS: readonly (readonly [Kind, string])[] = [['none', "Doesn't repeat"], ['daily', 'Every day'], ['weekly', 'Every week'], ['monthly', 'Every month'], ['yearly', 'Every year'], ['custom', 'Custom']];
// "Every month" is kept as a custom repeat of one month, as the hub does
const kindOf = (rep: Repeat): Kind => (rep.type === 'custom' && rep.unit === 'month' && rep.every === 1 ? 'monthly' : rep.type);

/** Make an event (event is null, `day` is where it starts) or change one. `undefined` keeps the sheet closed. */
export function EventForm({ event, day, onClose, onSaved }: { event: CalEvent | null | undefined; day: string; onClose(): void; onSaved?: (day: string) => void }) {
  const { people } = useApp();
  const { add, update, remove } = useCalendarActions();
  const [f, setF] = useState<any>({});
  const set = (patch: Record<string, unknown>) => setF((x: any) => ({ ...x, ...patch }));
  const setRep = (patch: Record<string, unknown>) => setF((x: any) => ({ ...x, rep: { ...x.rep, ...patch } }));

  useEffect(() => {
    if (event === undefined) return;
    setF({
      title: event?.title ?? '', emoji: event?.emoji ?? '📌', category: event?.category ?? 'other', people: event?.people ?? [],
      date: event?.date ?? day, endDate: event?.end_date ?? '', allDay: event?.all_day ?? true,
      start: event?.start_time ?? '09:00', end: event?.end_time ?? '', rep: event?.repeat ?? { type: 'none' },
      location: event?.location ?? '', notes: event?.notes ?? '', remind: event?.remind ?? null,
    });
  }, [event, day]);
  if (event === undefined) return null;

  const rep: Repeat = f.rep ?? { type: 'none' };
  const kind = kindOf(rep);
  const date: string = f.date || day;
  const days: number[] = ('days' in rep && rep.days) || [];
  const byWeek = kind === 'weekly' || (kind === 'custom' && (rep as any).unit === 'week');

  const setKind = (next: Kind) => {
    const until = (rep as any).until;
    const picked = days.length ? days : [weekday(date)];
    const made: any = next === 'weekly' ? { type: 'weekly', days: picked } : next === 'monthly' ? { type: 'custom', every: 1, unit: 'month' }
      : next === 'custom' ? { type: 'custom', every: 2, unit: 'week', days: picked } : { type: next };
    set({ rep: next !== 'none' && until ? { ...made, until } : made });
  };
  const pickCategory = (c: Category) => {
    const own = f.emoji !== CATEGORY_EMOJI[f.category as Category] && f.emoji !== '📌'; // keep an emoji they picked themselves
    set({ category: c, emoji: own ? f.emoji : CATEGORY_EMOJI[c], ...(c === 'birthday' && rep.type === 'none' ? { rep: { type: 'yearly' } } : null) });
  };

  const save = async () => {
    const made: any = { ...rep };
    if (!made.until) delete made.until;
    if (byWeek && !days.length) made.days = [weekday(date)];
    const raw = {
      title: f.title, emoji: f.emoji, category: f.category, people: f.people, date,
      end_date: made.type === 'none' && f.endDate && f.endDate > date ? f.endDate : null, all_day: f.allDay,
      start_time: f.allDay ? null : f.start, end_time: f.allDay ? null : f.end || null, repeat: made,
      location: f.location, notes: f.notes, remind: f.remind,
    };
    const res = event ? await update(event.id, raw) : await add(raw);
    if (res) { onSaved?.(date); onClose(); }
  };
  const del = () => {
    if (!event) return;
    Alert.alert('Delete this event?', event.repeat.type === 'none' ? event.title : `"${event.title}" and every time it repeats.`,
      [{ text: 'Keep', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: () => { void remove(event.id).then(ok => { if (ok) onClose(); }); } }]);
  };

  const oneDay = kind === 'none' && f.allDay;
  // a reminder set to a time that is not on the list (set before this list changed, say) stays on offer
  const reminders = REMIND_CHOICES.some(r => r.minutes === f.remind) || f.remind === undefined ? REMIND_CHOICES : [...REMIND_CHOICES, { minutes: f.remind as number, label: remindText(f.remind) }];

  return (
    <Sheet visible onClose={onClose} title={event ? 'Edit event' : 'New event'} full>
      <Input label="Title" value={f.title ?? ''} onChangeText={title => set({ title })} placeholder="e.g. Swimming lessons" maxLength={80} autoCapitalize="sentences" />
      <Group label="Type">
        <Chips>{CATEGORIES.map(c => <HubChip key={c} label={`${CATEGORY_EMOJI[c]} ${CATEGORY_LABELS[c]}`} on={f.category === c} onPress={() => pickCategory(c)} />)}</Chips>
      </Group>
      <EmojiPicker label="Picture" value={f.emoji ?? ''} onChange={emoji => set({ emoji })} quick={EVENT_EMOJIS} />
      <Group label="Who is it for">
        <PeopleChips people={people} value={f.people ?? []} onChange={p => set({ people: p })} all="Everyone" />
      </Group>
      <SwitchRow label="All day" value={!!f.allDay} onChange={allDay => set({ allDay })} />
      <DateField label={oneDay ? 'Starts' : 'Date'} value={date} onChange={v => set({ date: v })} />
      {oneDay ? <DateField label="Ends" note="(optional, for a trip or camp)" value={f.endDate || null} min={date} onChange={endDate => set({ endDate })} onClear={() => set({ endDate: '' })} /> : null}
      {!f.allDay ? (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}><Input label="From" value={f.start ?? ''} onChangeText={v => set({ start: formatTime(v) })} placeholder="15:30" keyboardType="number-pad" /></View>
          <View style={{ flex: 1 }}><Input label="To" note="(optional)" value={f.end ?? ''} onChangeText={v => set({ end: formatTime(v) })} placeholder="16:30" keyboardType="number-pad" /></View>
        </View>
      ) : null}
      <Select<Kind> label="Repeats" options={KINDS} value={kind} onChange={setKind} />
      {kind === 'custom' ? (
        <>
          <RoundStepper label="Every" value={(rep as any).every ?? 2} onChange={every => setRep({ every })} min={1} max={365} />
          <Seg<'day' | 'week' | 'month'> options={[['day', 'days'], ['week', 'weeks'], ['month', 'months']]} value={(rep as any).unit} onChange={unit => setRep({ unit })} />
        </>
      ) : null}
      {byWeek ? (
        <Chips>{WEEKDAYS.map((d, i) => <HubChip key={d} label={d} on={days.includes(i)} onPress={() => setRep({ days: days.includes(i) ? days.filter(x => x !== i) : [...days, i].sort() })} />)}</Chips>
      ) : null}
      {kind !== 'none' ? <DateField label="Repeats until" note="(optional, like the end of the term)" value={(rep as any).until ?? null} min={date} onChange={until => setRep({ until })} onClear={() => setRep({ until: undefined })} /> : null}
      <Input label="Location" note="(optional)" value={f.location ?? ''} onChangeText={location => set({ location })} maxLength={100} autoCapitalize="sentences" />
      <Input label="Notes" note="(optional)" value={f.notes ?? ''} onChangeText={notes => set({ notes })} placeholder="What to bring" maxLength={300} multiline autoCapitalize="sentences" />
      <Select<number | null> label="Remind" options={reminders.map(r => [r.minutes, r.label] as const)} value={f.remind ?? null} onChange={remind => set({ remind })} />
      {f.remind !== null && f.remind !== undefined && f.allDay ? <Hint>An all day event reminds you at 8am.</Hint> : null}
      {kind !== 'none' && event ? <Hint>Changes apply to every repeat of this event.</Hint> : null}
      <Actions save="Save event" onSave={save} onRemove={event ? del : undefined} />
    </Sheet>
  );
}

/** One thing on the calendar, read only: what, when, where and who, as the hub's detail sheet has it. */
export function EntryDetail({ entry, onClose, onOpenChores }: { entry: Entry | null; onClose(): void; onOpenChores(): void }) {
  const { people, today } = useApp();
  const t = useTheme();
  if (!entry) return null;
  const i = entryInfo(entry);
  const who = people.filter(p => i.whose.includes(p.id));
  const colour = who[0]?.color ?? i.colour;
  const day = entry.kind === 'event' ? entry.occ.occurs : entry.kind === 'ha' ? entry.ha.date : entry.item.date;
  const when = entry.kind === 'event' ? [timeText(entry.occ), spanText(entry.occ)].filter(Boolean).join(' · ')
    : entry.kind === 'ha' ? timeText(entry.ha) : entry.chore.due_time ? `By ${entry.chore.due_time}` : 'All day';
  const source = entry.kind === 'event' ? entry.occ : entry.kind === 'ha' ? entry.ha : null;
  const facts: (readonly [keyof typeof MaterialCommunityIcons.glyphMap, string])[] = [['clock-outline', when]];
  if (source?.location) facts.push(['map-marker-outline', source.location]);
  if (who.length) facts.push(['account-multiple-outline', who.map(p => p.name).join(', ')]);
  if (entry.kind === 'ha') facts.push(['calendar-sync-outline', entry.ha.name]);
  if (entry.kind === 'chore') {
    const s = entry.item.status;
    facts.push(['check-circle-outline', `Chore${entry.chore.points ? ` · +${entry.chore.points} ★` : ''}${s !== 'open' ? ` · ${s === 'approved' ? 'done' : s}` : ''}`]);
  }
  if (source?.notes) facts.push(['text', source.notes]);
  return (
    <Sheet visible onClose={onClose}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ width: 56, height: 56, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: `${colour}38` }}>
          <Text style={{ fontSize: 34 }}>{i.emoji}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text accessibilityRole="header" style={{ color: t.text, fontSize: 20, fontWeight: '800' }}>{i.title}</Text>
          <Text style={{ color: t.muted, fontSize: 13.5 }}>{dayLabel(day, today)}</Text>
        </View>
      </View>
      <View style={{ gap: 10 }}>
        {facts.map(([icon, text]) => (
          <View key={icon} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
            <MaterialCommunityIcons name={icon} size={20} color={t.muted} />
            <Text style={{ flex: 1, color: t.text, fontSize: 14.5 }}>{text}</Text>
          </View>
        ))}
      </View>
      {entry.kind === 'chore' ? <Primary label="Open chores" onPress={() => { onClose(); onOpenChores(); }} /> : null}
      {entry.kind === 'ha' ? <Hint>This comes from a Home Assistant calendar, so it is changed there.</Hint> : null}
    </Sheet>
  );
}
