// The Recipes tab, as in the hub: search, the All / Courses / Categories / Collections / Favourites / Recent chips with the
// filter button, the Tonight card, then Favourites and All Recipes as a list or as picture tiles.
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, ScrollView, View } from 'react-native';
import { Text, TextInput } from '@/components/text';
import { facets as facetsOf, filterRecipes, hasActiveFilter, NO_FILTER, recentRecipes, recipeSections, type MealsPrefs, type Mode, type RecipeFilter } from '@/core/meals-look';
import { monday } from '@/core/dates';
import { planWeek, type Recipe } from '@/core/recipes-logic';
import { useApp } from '@/data/app-context';
import { useTheme } from '@/theme/theme';
import { useRecipeActions } from './actions';
import { FilterSheet } from './filter-sheet';
import { RecipeRow, RecipeTile, SectionHead, Square, Tonight, type IconName } from './parts';

type Row =
  | { key: string; kind: 'head'; id: string; label: string; count: number }
  | { key: string; kind: 'recipe'; recipe: Recipe; last: boolean }
  | { key: string; kind: 'tiles'; recipes: Recipe[] };

const MODES: { id: Mode; label: string; icon: IconName }[] = [
  { id: 'all', label: 'All', icon: 'view-grid-outline' },
  { id: 'courses', label: 'Courses', icon: 'silverware-fork-knife' },
  { id: 'categories', label: 'Categories', icon: 'tag-multiple-outline' },
  { id: 'collections', label: 'Collections', icon: 'folder-multiple-outline' },
  { id: 'favourites', label: 'Favourites', icon: 'heart-outline' },
  { id: 'recent', label: 'Recent', icon: 'history' },
];

export function RecipesTab({ prefs, recent, onOpen, onPlanTonight }: { prefs: MealsPrefs; recent: string[]; onOpen(r: Recipe): void; onPlanTonight(): void }) {
  const t = useTheme();
  const { recipesData, today } = useApp();
  const { favourite } = useRecipeActions();
  const [filter, setFilter] = useState<RecipeFilter>(NO_FILTER);
  const [tag, setTag] = useState<string | null>(null);
  const [sheet, setSheet] = useState(false);
  const [closed, setClosed] = useState<Record<string, boolean>>({});
  const [width, setWidth] = useState(0);

  const facets = useMemo(() => facetsOf(recipesData), [recipesData]);
  const tags = useMemo(() => [...new Set(recipesData.recipes.flatMap(r => r.tags))].sort((a, b) => a.localeCompare(b)), [recipesData]);
  const list = useMemo(() => {
    const found = filterRecipes(recipesData, filter, recent, prefs.recentCount);
    return tag ? found.filter(r => r.tags.includes(tag)) : found;
  }, [recipesData, filter, recent, prefs.recentCount, tag]);
  const sections = useMemo(() => recipeSections(list, filter, prefs.favourites && !tag), [list, filter, prefs.favourites, tag]);
  const counts = useMemo(() => ({
    all: recipesData.recipes.length, favourites: recipesData.recipes.filter(r => r.is_favourite).length,
    recent: recentRecipes(recipesData, recent, prefs.recentCount).length,
  }), [recipesData, recent, prefs.recentCount]);

  const tiles = prefs.view === 'tile';
  const columns = Math.max(2, Math.floor((width + 10) / 165));
  const tileWidth = width ? Math.floor((width - 10 * (columns - 1)) / columns) : 0;

  const rows = useMemo<Row[]>(() => {
    const out: Row[] = [];
    for (const s of sections) {
      if (s.label) out.push({ key: `h-${s.id}`, kind: 'head', id: s.id, label: s.label, count: s.items.length });
      if (closed[s.id] && !tiles) continue;
      if (tiles) for (let i = 0; i < s.items.length; i += columns) out.push({ key: `t-${s.id}-${i}`, kind: 'tiles', recipes: s.items.slice(i, i + columns) });
      else s.items.forEach((r, n) => out.push({ key: `r-${r.id}`, kind: 'recipe', recipe: r, last: n === s.items.length - 1 }));
    }
    return out;
  }, [sections, closed, tiles, columns]);

  // Tonight shows only when nothing narrows the list, as in the hub
  const week = useMemo(() => planWeek(recipesData, monday(today)), [recipesData, today]);
  const dinners = week.filter(d => d.meals.some(m => m.entry.meal_type === 'dinner')).length;
  const dinner = week.find(d => d.day === today)?.meals.find(m => m.entry.meal_type === 'dinner') ?? null;
  const showTonight = filter.mode === 'all' && !filter.text.trim() && !tag && !hasActiveFilter(filter) && !filter.courses.length && !filter.categories.length && !filter.collections.length;
  const weekday = new Date(`${today}T12:00:00`).toLocaleDateString(undefined, { weekday: 'long' });

  const setMode = (mode: Mode) => setFilter(f => ({ ...f, mode, courses: mode === 'all' ? [] : f.courses, categories: mode === 'all' ? [] : f.categories, collections: mode === 'all' ? [] : f.collections }));
  const toggle = (kind: 'courses' | 'categories' | 'collections', v: string) => setFilter(f => ({ ...f, [kind]: f[kind].includes(v) ? f[kind].filter(x => x !== v) : [...f[kind], v] }));
  const sub = filter.mode === 'courses' ? { kind: 'courses' as const, items: facets.courses }
    : filter.mode === 'categories' ? { kind: 'categories' as const, items: facets.categories }
    : filter.mode === 'collections' ? { kind: 'collections' as const, items: facets.collections } : null;

  const header = (
    <View style={{ gap: 12, paddingBottom: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: t.surface2, borderRadius: 14, borderWidth: 1, borderColor: filter.text ? t.accent : 'transparent', paddingHorizontal: 14, minHeight: 50 }}>
        <MaterialCommunityIcons name="magnify" size={20} color={t.muted} />
        <TextInput value={filter.text} onChangeText={text => setFilter(f => ({ ...f, text }))} placeholder="Search recipes…" placeholderTextColor={t.muted} accessibilityLabel="Search recipes"
          style={{ flex: 1, color: t.text, fontSize: 16, paddingVertical: 10 }} />
        {filter.text ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Clear search" onPress={() => setFilter(f => ({ ...f, text: '' }))} hitSlop={10}>
            <MaterialCommunityIcons name="close" size={20} color={t.muted} />
          </Pressable>
        ) : null}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingRight: 8 }} style={{ flex: 1 }}>
          {MODES.map(m => {
            const on = filter.mode === m.id;
            return (
              <Pressable key={m.id} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => setMode(m.id)}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 6, height: 40, paddingHorizontal: 16, borderRadius: 999, backgroundColor: on ? t.text : t.surface2 }}>
                <Text style={{ color: on ? t.bg : t.text, fontWeight: '800', fontSize: 14 }}>{m.label}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
        <Square icon="tune-variant" label="Filter and sort" onPress={() => setSheet(true)} dot={hasActiveFilter(filter) || !!tag} />
      </View>
      {sub && sub.items.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ marginHorizontal: -16 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}>
          {[['', 'All', 0] as const, ...sub.items.map(([v, n]) => [v, v, n] as const)].map(([v, label, n]) => {
            const on = v ? filter[sub.kind].includes(v) : !filter[sub.kind].length;
            return (
              <Pressable key={label} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => (v ? toggle(sub.kind, v) : setFilter(f => ({ ...f, [sub.kind]: [] })))}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 6, height: 36, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1.5, borderColor: on ? t.accent : t.border, backgroundColor: on ? t.surface2 : 'transparent' }}>
                <Text style={{ color: t.text, fontWeight: '700', fontSize: 14 }}>{label}</Text>
                {v ? <View style={{ minWidth: 20, height: 20, borderRadius: 10, backgroundColor: t.accent, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5 }}><Text style={{ color: t.accentInk, fontSize: 11, fontWeight: '800' }}>{n}</Text></View> : null}
              </Pressable>
            );
          })}
        </ScrollView>
      ) : null}
      {tag ? (
        <Pressable accessibilityRole="button" accessibilityLabel={`Remove tag ${tag}`} onPress={() => setTag(null)}
          style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, height: 34, paddingHorizontal: 14, borderRadius: 999, backgroundColor: t.accent }}>
          <Text style={{ color: t.accentInk, fontWeight: '700', fontSize: 13 }}>{tag}</Text>
          <MaterialCommunityIcons name="close" size={16} color={t.accentInk} />
        </Pressable>
      ) : null}
      {showTonight && recipesData.recipes.length ? (
        <Tonight recipe={dinner?.recipe ?? null} day={weekday} planned={dinners} servings={dinner?.entry.servings ?? null} onCook={() => dinner && onOpen(dinner.recipe)} onPlan={onPlanTonight} />
      ) : null}
    </View>
  );

  const message = !recipesData.recipes.length ? 'No recipes yet — add one!'
    : filter.text || tag ? 'No matching recipes'
    : filter.stars > 0 ? `No recipes with ${filter.stars}+ stars`
    : filter.mode === 'favourites' ? 'No favourites yet — heart a recipe!'
    : filter.mode === 'recent' ? 'No recently viewed recipes yet.' : 'No matching recipes';
  const empty = (
    <View style={{ alignItems: 'center', paddingVertical: 56, gap: 10 }}>
      <MaterialCommunityIcons name="pot-steam-outline" size={54} color={t.muted} style={{ opacity: 0.5 }} />
      <Text style={{ color: t.muted, fontSize: 15 }}>{message}</Text>
    </View>
  );

  return (
    <View style={{ flex: 1 }} onLayout={e => setWidth(e.nativeEvent.layout.width - 32)}>
      <FlatList data={rows} keyExtractor={r => r.key} keyboardShouldPersistTaps="handled" ListHeaderComponent={header} ListEmptyComponent={empty}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 40, gap: tiles ? 10 : 0 }} initialNumToRender={10} maxToRenderPerBatch={10} windowSize={9}
        renderItem={({ item }) => {
          if (item.kind === 'head') return <SectionHead label={item.label} count={item.count} open={!closed[item.id]} onToggle={tiles ? undefined : () => setClosed(c => ({ ...c, [item.id]: !c[item.id] }))} />;
          if (item.kind === 'recipe') return <RecipeRow recipe={item.recipe} last={item.last} onOpen={() => onOpen(item.recipe)} onFavourite={() => { void favourite(item.recipe.id); }} />;
          return (
            <View style={{ flexDirection: 'row', gap: 10 }}>
              {tileWidth ? item.recipes.map(r => <RecipeTile key={r.id} recipe={r} width={tileWidth} onOpen={() => onOpen(r)} onFavourite={() => { void favourite(r.id); }} />) : null}
            </View>
          );
        }} />
      <FilterSheet visible={sheet} filter={filter} onChange={setFilter} onClose={() => setSheet(false)} facets={facets} counts={counts} tags={tags} tag={tag} onTag={setTag} />
    </View>
  );
}
