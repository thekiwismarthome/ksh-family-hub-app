import { useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { EMOJI, GROUPS } from '@/core/emoji-data';
import { searchEmoji } from '@/core/emoji-search';
import { useTheme } from '@/theme/theme';
import { Group } from './hub-form';
import { Text, TextInput } from '@/components/text';

const QUICK_DEFAULT = ['✅', '🛏️', '🧹', '🍽️', '🗑️', '🐶', '📚', '🦷', '🧺', '🏊', '⚽', '🎹'];

/** Pick an emoji: a quick row to start with, a search box ("swim" finds 🏊), and every emoji by group. */
export function EmojiPicker({ value, onChange, quick = QUICK_DEFAULT, label = 'Emoji' }: { value: string; onChange(e: string): void; quick?: string[]; label?: string }) {
  const t = useTheme();
  const [q, setQ] = useState('');
  const [browse, setBrowse] = useState(false);
  const [group, setGroup] = useState(0);
  const results = useMemo(() => (q.trim() ? searchEmoji(q) : null), [q]);
  const list = results ?? (browse ? EMOJI.filter(e => e[2] === group).map(e => e[0]) : quick);

  const grid = (items: string[]) => (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
      {items.map(e => (
        <Pressable key={e} accessibilityRole="button" accessibilityLabel={`Choose ${e}`} onPress={() => { onChange(e); setQ(''); }}
          style={{ width: 42, height: 42, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: t.surface, borderWidth: 1, borderColor: value === e ? t.accent : 'transparent' }}>
          <Text style={{ fontSize: 22 }}>{e}</Text>
        </Pressable>
      ))}
    </View>
  );

  return (
    <View style={{ gap: 8 }}>
      <Group label={label}>{null}</Group>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={{ width: 56, height: 48, borderRadius: 14, backgroundColor: t.surface, borderWidth: 1, borderColor: t.border, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ fontSize: 26 }}>{value || '🙂'}</Text>
        </View>
        <TextInput value={q} onChangeText={setQ} placeholder="Search, e.g. swim, dentist, bins" placeholderTextColor={t.muted} accessibilityLabel="Search emoji"
          style={{ flex: 1, color: t.text, backgroundColor: t.surface, borderColor: t.border, borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 11, fontSize: 15 }} />
      </View>
      {browse && !results ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 4 }}>
          {GROUPS.map(([icon, name], i) => (
            <Pressable key={name} accessibilityRole="tab" accessibilityLabel={name} onPress={() => setGroup(i)}
              style={{ width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: group === i ? t.surface2 : t.surface }}>
              <Text style={{ fontSize: 20 }}>{icon}</Text>
            </Pressable>
          ))}
        </ScrollView>
      ) : null}
      {results && !results.length ? <Text style={{ color: t.muted }}>No emoji found. Try another word.</Text> : (
        browse && !results ? <ScrollView style={{ maxHeight: 230 }} nestedScrollEnabled>{grid(list)}</ScrollView> : grid(list)
      )}
      {!results ? (
        <Pressable accessibilityRole="button" onPress={() => setBrowse(b => !b)} style={{ alignSelf: 'flex-start', borderWidth: 1, borderColor: t.border, borderRadius: 999, paddingVertical: 7, paddingHorizontal: 14 }}>
          <Text style={{ color: t.muted, fontWeight: '700', fontSize: 13 }}>{browse ? 'Show fewer' : 'Browse all emojis'}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}
