// "Filter and sort": what to show, then course, category and collection, the sort, and the lowest rating.
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Pressable, View } from 'react-native';
import { Text } from '@/components/text';
import { Button, Sheet } from '@/components/ui';
import { hasActiveFilter, NO_FILTER, type Facets, type Mode, type RecipeFilter, type Sort } from '@/core/meals-look';
import { useTheme } from '@/theme/theme';
import { STAR } from './parts';

export function FilterSheet({ visible, filter, onChange, onClose, facets, counts }: {
  visible: boolean; filter: RecipeFilter; onChange(f: RecipeFilter): void; onClose(): void; facets: Facets; counts: { all: number; favourites: number; recent: number };
}) {
  const t = useTheme();
  const picked = filter.courses.length + filter.categories.length + filter.collections.length > 0;
  const show = (mode: Mode) => filter.mode === mode && !picked;
  const setMode = (mode: Mode) => onChange({ ...filter, mode, courses: [], categories: [], collections: [] });
  const pick = (kind: 'courses' | 'categories' | 'collections', value: string) => onChange({ ...filter, mode: kind, courses: [], categories: [], collections: [], [kind]: [value] });

  const heading = (label: string) => <Text style={{ color: t.muted, fontSize: 11.5, fontWeight: '800', letterSpacing: 0.8, textTransform: 'uppercase', marginTop: 6 }}>{label}</Text>;
  const rows = (items: { key: string; label: React.ReactNode; count?: number; on: boolean; onPress(): void; a11y: string }[]) => (
    <View style={{ backgroundColor: t.surface, borderRadius: 16, borderWidth: 1, borderColor: t.border, overflow: 'hidden' }}>
      {items.map((o, i) => (
        <Pressable key={o.key} accessibilityRole="radio" accessibilityState={{ checked: o.on }} accessibilityLabel={o.a11y} onPress={o.onPress}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 50, paddingHorizontal: 14, borderTopWidth: i ? 1 : 0, borderTopColor: t.border, backgroundColor: o.on ? t.surface2 : 'transparent' }}>
          <View style={{ flex: 1 }}>{typeof o.label === 'string' ? <Text style={{ color: o.on ? t.accent : t.text, fontSize: 16, fontWeight: '700' }}>{o.label}</Text> : o.label}</View>
          {o.count !== undefined ? <Text style={{ color: t.muted, fontSize: 14 }}>{o.count}</Text> : null}
          {o.on ? <MaterialCommunityIcons name="check" size={20} color={t.accent} /> : <View style={{ width: 20 }} />}
        </Pressable>
      ))}
    </View>
  );
  const values = (label: string, kind: 'courses' | 'categories' | 'collections', list: [string, number][]) => list.length ? (
    <>
      {heading(label)}
      {rows(list.map(([v, n]) => ({ key: v, label: v, count: n, on: filter[kind].includes(v), onPress: () => pick(kind, v), a11y: `${label} ${v}` })))}
    </>
  ) : null;
  const sorts: [Sort, string][] = [['default', 'Favourites first'], ['rating', 'Highest rated'], ['time', 'Quickest'], ['name', 'A to Z']];
  const stars = (n: number) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
      {[1, 2, 3, 4, 5].map(i => <MaterialCommunityIcons key={i} name={i <= n ? 'star' : 'star-outline'} size={20} color={STAR} />)}
      {n < 5 ? <Text style={{ color: t.muted, fontSize: 13, marginLeft: 6 }}>{n}+</Text> : null}
    </View>
  );
  return (
    <Sheet visible={visible} onClose={onClose} title="Filter and sort" full>
      {heading('Show')}
      {rows([
        { key: 'all', label: 'All recipes', count: counts.all, on: show('all'), onPress: () => setMode('all'), a11y: 'Show all recipes' },
        { key: 'fav', label: 'Favourites', count: counts.favourites, on: show('favourites'), onPress: () => setMode('favourites'), a11y: 'Show favourites' },
        { key: 'rec', label: 'Recent', count: counts.recent, on: show('recent'), onPress: () => setMode('recent'), a11y: 'Show recent recipes' },
      ])}
      {values('Course', 'courses', facets.courses)}
      {values('Category', 'categories', facets.categories)}
      {values('Collection', 'collections', facets.collections)}
      {heading('Sort by')}
      {rows(sorts.map(([id, label]) => ({ key: id, label, on: filter.sort === id, onPress: () => onChange({ ...filter, sort: id }), a11y: `Sort by ${label}` })))}
      {heading('Minimum rating')}
      {rows([
        { key: '0', label: 'Any rating', on: filter.stars === 0, onPress: () => onChange({ ...filter, stars: 0 }), a11y: 'Any rating' },
        ...[5, 4, 3, 2, 1].map(n => ({ key: String(n), label: stars(n), on: filter.stars === n, onPress: () => onChange({ ...filter, stars: n }), a11y: `${n} stars and up` })),
      ])}
      <View style={{ flexDirection: 'row', gap: 10, marginTop: 6 }}>
        {hasActiveFilter(filter) || picked || filter.mode !== 'all' ? <Button kind="quiet" label="Reset filters" onPress={() => onChange({ ...NO_FILTER, text: filter.text })} style={{ flex: 1 }} /> : null}
        <Button label="Done" onPress={onClose} style={{ flex: 1 }} />
      </View>
    </Sheet>
  );
}
