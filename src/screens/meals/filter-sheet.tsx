// "Filter and sort": what to show, then course, category and collection, the sort, and the lowest rating.
import { Pressable, View } from 'react-native';
import { Text } from '@/components/text';
import { Button, Sheet } from '@/components/ui';
import { hasActiveFilter, NO_FILTER, type Facets, type Mode, type RecipeFilter, type Sort } from '@/core/meals-look';
import { useTheme } from '@/theme/theme';

export function FilterSheet({ visible, filter, onChange, onClose, facets, counts, tags, tag, onTag }: {
  visible: boolean; filter: RecipeFilter; onChange(f: RecipeFilter): void; onClose(): void; facets: Facets; counts: { all: number; favourites: number; recent: number };
  tags: string[]; tag: string | null; onTag(tag: string | null): void;
}) {
  const t = useTheme();
  const picked = filter.courses.length + filter.categories.length + filter.collections.length > 0;
  const show = (mode: Mode) => filter.mode === mode && !picked;
  const setMode = (mode: Mode) => onChange({ ...filter, mode, courses: [], categories: [], collections: [] });
  const pick = (kind: 'courses' | 'categories' | 'collections', value: string) => onChange({ ...filter, mode: kind, courses: [], categories: [], collections: [], [kind]: [value] });

  const heading = (label: string) => <Text style={{ color: t.muted, fontSize: 11.5, fontWeight: '800', letterSpacing: 0.8, textTransform: 'uppercase', marginTop: 6 }}>{label}</Text>;
  const rows = (items: { key: string; label: React.ReactNode; count?: number; on: boolean; onPress(): void; a11y: string }[]) => (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {items.map(o => (
        <Pressable key={o.key} accessibilityRole="radio" accessibilityState={{ checked: o.on }} accessibilityLabel={o.a11y} onPress={o.onPress}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 36, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1.5, borderColor: o.on ? t.accent : t.border, backgroundColor: o.on ? t.accent : t.surface }}>
          {typeof o.label === 'string' ? <Text style={{ color: o.on ? t.accentInk : t.text, fontSize: 14, fontWeight: '700' }}>{o.label}</Text> : o.label}
          {o.count !== undefined ? <Text style={{ color: o.on ? t.accentInk : t.muted, fontSize: 12, fontWeight: '700' }}>{o.count}</Text> : null}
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
      {tags.length ? (
        <>
          {heading('Tag')}
          {rows(tags.map(g => ({ key: g, label: g, on: tag === g, onPress: () => onTag(tag === g ? null : g), a11y: `Tag ${g}` })))}
        </>
      ) : null}
      {heading('Sort by')}
      {rows(sorts.map(([id, label]) => ({ key: id, label, on: filter.sort === id, onPress: () => onChange({ ...filter, sort: id }), a11y: `Sort by ${label}` })))}
      {heading('Minimum rating')}
      {rows([
        { key: '0', label: 'Any rating', on: filter.stars === 0, onPress: () => onChange({ ...filter, stars: 0 }), a11y: 'Any rating' },
        ...[5, 4, 3, 2, 1].map(n => ({ key: String(n), label: n < 5 ? `★ ${n}+` : '★ 5', on: filter.stars === n, onPress: () => onChange({ ...filter, stars: n }), a11y: `${n} stars and up` })),
      ])}
      <View style={{ flexDirection: 'row', gap: 10, marginTop: 6 }}>
        {hasActiveFilter(filter) || picked || filter.mode !== 'all' || tag ? <Button kind="quiet" label="Reset filters" onPress={() => { onTag(null); onChange({ ...NO_FILTER, text: filter.text }); }} style={{ flex: 1 }} /> : null}
        <Button label="Done" onPress={onClose} style={{ flex: 1 }} />
      </View>
    </Sheet>
  );
}
