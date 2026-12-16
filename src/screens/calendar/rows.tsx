// One thing on the calendar, drawn the way the hub draws it: a coloured edge (the person's colour, or the type's), the
// faces of who it is for, a picture on a tinted tile, the name and, underneath, when and where.
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Pressable, View } from 'react-native';
import { Text } from '@/components/text';
import { Avatar } from '@/components/ui';
import { CATEGORY_COLOURS, spanText, timeText, type Entry } from '@/core/calendar-view';
import { HA_COLOUR, type HaEvent } from '@/core/ha-calendar';
import type { Person } from '@/core/people';
import { useTheme } from '@/theme/theme';
import { GREEN } from '@/screens/chores/hub-bits';

export const CHORE_COLOUR = '#3db6cc';

const haKey = (h: HaEvent): string => `h${h.calendar}|${h.date}|${h.start_time ?? ''}|${h.title}`;

export type EntryInfo = { key: string; emoji: string; title: string; sub: string; colour: string; whose: string[]; done: boolean; time: string };

/** What a row needs to know about an entry, whatever kind it is. */
export function entryInfo(e: Entry): EntryInfo {
  if (e.kind === 'event') {
    const o = e.occ;
    return { key: `${o.event_id}${o.occurs}`, emoji: o.emoji, title: o.title, colour: CATEGORY_COLOURS[o.category], whose: o.people, done: false, time: o.all_day ? '' : o.start_time ?? '',
      sub: [timeText(o), spanText(o), o.location].filter(Boolean).join(' · ') };
  }
  if (e.kind === 'ha') {
    const h = e.ha;
    return { key: haKey(h), emoji: '🗓️', title: h.title, colour: HA_COLOUR, whose: [], done: false, time: h.all_day ? '' : h.start_time ?? '',
      sub: [timeText(h), h.location, h.name].filter(Boolean).join(' · ') };
  }
  const c = e.chore;
  const done = e.item.status === 'approved' || e.item.status === 'done';
  return { key: `c${c.id}${e.item.date}`, emoji: c.emoji, title: c.name, colour: CHORE_COLOUR, whose: c.assignees, done, time: c.due_time ?? '',
    sub: `${c.due_time ? `By ${c.due_time}` : 'All day'} · chore` };
}

/** Round faces in each person's colour; nobody listed means the whole family. */
function Who({ people, size, anyone }: { people: Person[]; size: number; anyone: boolean }) {
  const t = useTheme();
  if (!people.length) {
    return anyone ? <MaterialCommunityIcons name="account-group-outline" size={size - 6} color={t.muted} style={{ marginHorizontal: 2 }} /> : null;
  }
  return (
    <View style={{ flexDirection: 'row' }} accessibilityLabel={people.map(p => p.name).join(', ')}>
      {people.slice(0, 4).map((p, i) => (
        <View key={p.id} style={{ marginLeft: i ? -size * 0.3 : 0, borderRadius: size, borderWidth: 2, borderColor: t.surface2 }}>
          <Avatar person={p} size={size} />
        </View>
      ))}
    </View>
  );
}

export function CalRow({ entry, people, face, onPress, compact, right }: { entry: Entry; people: Person[]; face: 'left' | 'right'; onPress?: () => void; compact?: boolean; right?: React.ReactNode }) {
  const t = useTheme();
  const i = entryInfo(entry);
  const folks = people.filter(p => i.whose.includes(p.id));
  const stripe = folks.length ? folks.map(p => p.color) : [i.colour];
  const faces = <Who people={folks} size={compact ? 22 : 30} anyone={entry.kind !== 'ha'} />;
  const chore = entry.kind === 'chore';
  if (compact) {
    // narrow columns (a week on a tablet): the faces and the picture on one line, the words under them
    return (
      <Pressable accessibilityRole="button" accessibilityLabel={`${i.emoji} ${i.title}`} onPress={onPress} disabled={!onPress}
        style={({ pressed }) => ({ borderRadius: 12, borderWidth: 1, borderLeftWidth: 4, borderColor: t.border, borderLeftColor: stripe[0], borderStyle: chore ? 'dashed' : 'solid',
          backgroundColor: chore ? 'transparent' : t.surface2, paddingVertical: 6, paddingHorizontal: 7, gap: 3, opacity: pressed ? 0.75 : 1 })}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          {face === 'left' ? faces : null}
          <Text style={{ fontSize: 17 }}>{i.emoji}</Text>
          <View style={{ flex: 1 }} />
          {face === 'right' ? faces : null}
          {i.done ? <MaterialCommunityIcons name="check-circle" size={18} color={GREEN} /> : null}
        </View>
        <Text style={{ color: t.text, fontSize: 13, fontWeight: '700', textDecorationLine: i.done ? 'line-through' : 'none', opacity: i.done ? 0.6 : 1 }}>{i.title}</Text>
        {i.sub ? <Text style={{ color: t.muted, fontSize: 11.5 }}>{i.sub}</Text> : null}
      </Pressable>
    );
  }
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${i.emoji} ${i.title}`} onPress={onPress} disabled={!onPress}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: compact ? 6 : 10, borderRadius: 14, borderWidth: 1, borderColor: t.border, borderStyle: chore ? 'dashed' : 'solid',
        backgroundColor: chore ? 'transparent' : t.surface2, overflow: 'hidden', paddingVertical: compact ? 6 : 8, paddingRight: 10, opacity: pressed ? 0.75 : 1 })}>
      <View style={{ alignSelf: 'stretch', width: compact ? 4 : 6 }}>
        {stripe.map((c, n) => <View key={`${c}${n}`} style={{ flex: 1, backgroundColor: c }} />)}
      </View>
      {face === 'left' ? faces : null}
      <View style={{ width: compact ? 26 : 34, height: compact ? 26 : 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: `${i.colour}33` }}>
        <Text style={{ fontSize: compact ? 15 : 20 }}>{i.emoji}</Text>
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={compact ? 2 : 1} style={{ color: t.text, fontSize: compact ? 13 : 14.5, fontWeight: '700', textDecorationLine: i.done ? 'line-through' : 'none', opacity: i.done ? 0.6 : 1 }}>{i.title}</Text>
        {i.sub ? <Text numberOfLines={compact ? 2 : 1} style={{ color: t.muted, fontSize: 12 }}>{i.sub}</Text> : null}
      </View>
      {face === 'right' ? faces : null}
      {i.done && !right ? <MaterialCommunityIcons name="check-circle" size={20} color={GREEN} /> : null}
      {right}
    </Pressable>
  );
}
