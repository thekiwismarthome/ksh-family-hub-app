import { memo, useMemo, useState, type ReactElement } from 'react';
import { FlatList, Pressable, ScrollView, View } from 'react-native';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { Body, Button, Card, Chip, Screen, Segmented, Title } from '@/components/ui';
import { WhoButton, WhoSheet } from '@/components/who-sheet';
import { dayLabel } from '@/core/chores-view';
import { addDays, monday } from '@/core/dates';
import { allTags, planIngredients, planWeek, searchRecipes, type Recipe, type RecipeQuery } from '@/core/recipes-logic';
import { useApp } from '@/data/app-context';
import { useTheme } from '@/theme/theme';
import { useWide } from '@/theme/layout';
import { useRecipeActions } from './actions';
import { ImportSheet, RecipeForm } from './recipe-form';
import { PlanSheet, mealLabel, type PlanTarget } from './plan-sheet';
import { Text, TextInput } from '@/components/text';

type Tab = 'recipes' | 'planner';
const SORTS: { id: NonNullable<RecipeQuery['sort']>; label: string }[] = [{ id: 'name', label: 'A–Z' }, { id: 'newest', label: 'Newest' }, { id: 'rating', label: 'Best rated' }, { id: 'quickest', label: 'Quickest' }];

export const stars = (n: number | null): string => (n ? '★'.repeat(n) + '☆'.repeat(5 - n) : '');
export const timeLabel = (r: Pick<Recipe, 'total_time' | 'prep_time' | 'cook_time'>): string => {
  const m = r.total_time ?? ((r.prep_time ?? 0) + (r.cook_time ?? 0) || null);
  if (!m) return '';
  return m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}` : `${m} min`;
};

export function MealsScreen() {
  const [tab, setTab] = useState<Tab>('recipes');
  const [who, setWho] = useState(false);
  const wide = useWide();
  const tabs = <Segmented<Tab> value={tab} onChange={setTab} options={[{ id: 'recipes', label: 'Recipes', icon: 'book-open-variant' }, { id: 'planner', label: wide ? 'Planner' : 'Meal plan', icon: 'calendar-week' }]} />;
  return (
    <Screen title="Meals" right={<WhoButton onPress={() => setWho(true)} />} max={1180}>
      {tab === 'recipes' ? <RecipesTab tabs={tabs} /> : (
        <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 120 }} keyboardShouldPersistTaps="handled">
          {tabs}
          <PlannerTab />
        </ScrollView>
      )}
      <WhoSheet visible={who} onClose={() => setWho(false)} />
    </Screen>
  );
}

/** One recipe in the list. Kept apart (and remembered) so scrolling does not redraw the ones already there. */
const RecipeRow = memo(function RecipeRow({ r, picture, onOpen, wide, onFavourite }: { r: Recipe; picture: string | null; onOpen(r: Recipe): void; wide?: boolean; onFavourite?(id: string): void }) {
  const t = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Open ${r.name}`} onPress={() => onOpen(r)}
      style={wide ? { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: t.border }
        : { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: t.surface, borderRadius: 18, padding: 10, borderWidth: 1, borderColor: t.border, marginBottom: 14 }}>
      {picture ? <Image source={{ uri: picture }} recyclingKey={r.id} contentFit="cover" cachePolicy="memory-disk" style={{ width: 64, height: 64, borderRadius: 12, backgroundColor: t.surface2 }} />
        : <View style={{ width: 64, height: 64, borderRadius: 12, backgroundColor: t.surface2, alignItems: 'center', justifyContent: 'center' }}><Text style={{ fontSize: 28 }}>🍽️</Text></View>}
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ color: t.text, fontSize: 16, fontWeight: '800' }} numberOfLines={2}>{r.name}</Text>
        <Text style={{ color: t.muted, fontSize: 12 }} numberOfLines={1}>{[timeLabel(r), r.servings ? `serves ${r.servings}` : null, r.courses[0]].filter(Boolean).join(' · ')}</Text>
        {r.rating ? <Text style={{ color: '#F5A524', fontSize: 13 }}>{stars(r.rating)}</Text> : null}
      </View>
      {wide && onFavourite ? (
        <Pressable accessibilityRole="button" accessibilityLabel={r.is_favourite ? `Remove ${r.name} from favourites` : `Add ${r.name} to favourites`} onPress={() => onFavourite(r.id)} hitSlop={10} style={{ paddingHorizontal: 8 }}>
          <Text style={{ color: r.is_favourite ? '#FF8A8F' : t.muted, fontSize: 24 }}>{r.is_favourite ? '♥' : '♡'}</Text>
        </Pressable>
      ) : r.is_favourite ? <Text style={{ color: '#F0555B', fontSize: 20 }}>♥</Text> : null}
    </Pressable>
  );
});

type ListRow = { key: string; recipe: Recipe } | { key: string; heading: string };

function RecipesTab({ tabs }: { tabs: ReactElement }) {
  const t = useTheme();
  const router = useRouter();
  const { recipesData, media, today } = useApp();
  const { canEdit, canPlan, favourite } = useRecipeActions();
  const wide = useWide();
  const [text, setText] = useState('');
  const [tag, setTag] = useState<string | null>(null);
  const [favs, setFavs] = useState(false);
  const [sort, setSort] = useState<NonNullable<RecipeQuery['sort']>>('name');
  const [form, setForm] = useState<Recipe | null | undefined>(undefined);
  const [importing, setImporting] = useState(false);
  const tags = useMemo(() => allTags(recipesData).slice(0, 12), [recipesData]);
  const list = useMemo(() => searchRecipes(recipesData, { text, tag, favourites: favs, sort }), [recipesData, text, tag, favs, sort]);
  const open = (r: Recipe) => router.push({ pathname: '/recipe/[id]', params: { id: r.id } });

  // a tablet also shows tonight's dinner, and the favourites first while nothing is being looked for
  const week = useMemo(() => planWeek(recipesData, monday(today)), [recipesData, today]);
  const todays = week.find(d => d.day === today)?.meals ?? [];
  const tonight = todays.find(m => m.entry.meal_type === 'dinner') ?? todays[0] ?? null;
  const dinners = week.filter(d => d.meals.some(m => m.entry.meal_type === 'dinner')).length;
  const rows = useMemo<ListRow[]>(() => {
    if (!wide || text.trim() || tag || favs) return list.map(r => ({ key: r.id, recipe: r }));
    const loved = list.filter(r => r.is_favourite), rest = list.filter(r => !r.is_favourite);
    return [
      ...(loved.length ? [{ key: 'h-fav', heading: `Favourites  ${loved.length}` }, ...loved.map(r => ({ key: r.id, recipe: r }))] : []),
      ...(rest.length ? [{ key: 'h-all', heading: `${loved.length ? 'Other' : 'All'} recipes  ${rest.length}` }, ...rest.map(r => ({ key: r.id, recipe: r }))] : []),
    ];
  }, [wide, list, text, tag, favs]);

  const search = (
    <TextInput value={text} onChangeText={setText} placeholder="Search recipes, ingredients, tags" placeholderTextColor={t.muted} accessibilityLabel="Search recipes"
      style={[{ color: t.text, backgroundColor: t.surface, borderRadius: wide ? 999 : 14, paddingHorizontal: 14, paddingVertical: wide ? 8 : 11, fontSize: 16, borderWidth: 1, borderColor: t.border }, wide && { width: 300 }]} />
  );

  const header = (
    <View style={{ gap: 14, marginBottom: 14 }}>
      {wide ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
          <View style={{ flex: 1 }}>{tabs}</View>
          {search}
          {canEdit ? <Button label="+ New recipe" onPress={() => setForm(null)} style={{ paddingVertical: 9 }} /> : null}
          {canEdit ? <Button kind="quiet" label="From a web page" onPress={() => setImporting(true)} style={{ paddingVertical: 9 }} /> : null}
        </View>
      ) : <>{tabs}{search}</>}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        <Chip label="All" on={!tag && !favs} onPress={() => { setTag(null); setFavs(false); }} />
        <Chip label="♥ Favourites" on={favs} onPress={() => setFavs(v => !v)} />
        {tags.map(g => <Chip key={g} label={g} on={tag === g} onPress={() => setTag(tag === g ? null : g)} />)}
      </ScrollView>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {SORTS.map(s => <Chip key={s.id} label={s.label} on={sort === s.id} onPress={() => setSort(s.id)} />)}
      </ScrollView>
      {wide && tonight ? (
        <View style={{ backgroundColor: t.accent, borderRadius: 26, padding: 20, gap: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: t.accentInk, fontWeight: '700', fontSize: 13 }}>{tonight.entry.meal_type === 'dinner' ? 'Tonight' : `Today · ${mealLabel(tonight.entry.meal_type)}`}</Text>
              <Text numberOfLines={1} style={{ color: t.accentInk, fontSize: 26, fontWeight: '800' }}>{tonight.recipe.name}</Text>
              <Text style={{ color: t.accentInk, fontSize: 13 }}>{[timeLabel(tonight.recipe), `serves ${tonight.entry.servings}`].filter(Boolean).join(' · ')}</Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel={`Cook ${tonight.recipe.name}`} onPress={() => open(tonight.recipe)} style={{ backgroundColor: t.accentInk, borderRadius: 999, paddingHorizontal: 24, paddingVertical: 11 }}>
              <Text style={{ color: t.accent, fontWeight: '800', fontSize: 15 }}>▶ Cook</Text>
            </Pressable>
          </View>
          {canPlan ? (
            <>
              <View style={{ height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.35)', overflow: 'hidden' }}><View style={{ width: `${(dinners / 7) * 100}%`, height: '100%', backgroundColor: t.accentInk }} /></View>
              <Text style={{ color: t.accentInk, fontSize: 12.5, fontWeight: '600' }}>{dinners} of 7 dinners planned this week</Text>
            </>
          ) : null}
        </View>
      ) : null}
    </View>
  );
  const empty = !recipesData.recipes.length ? (
    <Card style={{ gap: 8, marginBottom: 14 }}>
      <Title>No recipes yet</Title>
      <Body muted>{canEdit ? 'Add one from a web page, or write your own. Recipes are kept on this phone, so they work with no signal.' : 'A grown-up can add recipes.'}</Body>
    </Card>
  ) : <Card style={{ marginBottom: 14 }}><Body muted>No recipe matches that.</Body></Card>;
  const footer = canEdit && !wide ? (
    <View style={{ flexDirection: 'row', gap: 10 }}>
      <Button label="Add from a web page" onPress={() => setImporting(true)} style={{ flex: 1, paddingHorizontal: 8 }} />
      <Button kind="quiet" label="Write one" onPress={() => setForm(null)} style={{ flex: 1, paddingHorizontal: 8 }} />
    </View>
  ) : undefined;

  return (
    <>
      <FlatList data={rows} keyExtractor={r => r.key} renderItem={({ item }) => ('recipe' in item
          ? <RecipeRow r={item.recipe} picture={media(item.recipe.image_url)} onOpen={open} wide={wide} onFavourite={favourite} />
          : <Text accessibilityRole="header" style={{ color: t.muted, fontSize: 12, fontWeight: '800', letterSpacing: 0.6, textTransform: 'uppercase', paddingTop: 8, paddingBottom: 4 }}>{item.heading}</Text>)}
        ListHeaderComponent={header} ListEmptyComponent={empty} ListFooterComponent={footer}
        contentContainerStyle={{ padding: 16, paddingBottom: 120 }} keyboardShouldPersistTaps="handled"
        initialNumToRender={8} maxToRenderPerBatch={8} windowSize={11} />
      <RecipeForm recipe={form} onClose={() => setForm(undefined)} onSaved={open} />
      <ImportSheet open={importing} onClose={() => setImporting(false)} onSaved={open} />
    </>
  );
}

function PlannerTab() {
  const t = useTheme();
  const wide = useWide();
  const router = useRouter();
  const { recipesData, today } = useApp();
  const { canPlan, unplan, clearWeek, toShopping, activeListName } = useRecipeActions();
  const [start, setStart] = useState(monday(today));
  const [target, setTarget] = useState<PlanTarget>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const week = useMemo(() => planWeek(recipesData, start), [recipesData, start]);
  const count = week.reduce((n, d) => n + d.meals.length, 0);

  const shop = async () => {
    const name = await toShopping(planIngredients(recipesData, start));
    if (name) setNotice(`Added this week's ingredients to ${name}.`);
  };

  return (
    <>
      <Card style={{ gap: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Button kind="quiet" label="‹" onPress={() => setStart(addDays(start, -7))} style={{ paddingHorizontal: 16, paddingVertical: 6 }} />
          <Text accessibilityRole="header" style={{ flex: 1, textAlign: 'center', color: t.text, fontWeight: '800', fontSize: 16 }}>
            {start === monday(today) ? 'This week' : `Week of ${new Date(`${start}T12:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}`}
          </Text>
          <Button kind="quiet" label="›" onPress={() => setStart(addDays(start, 7))} style={{ paddingHorizontal: 16, paddingVertical: 6 }} />
        </View>
        {start !== monday(today) ? <Button kind="quiet" label="Back to this week" onPress={() => setStart(monday(today))} style={{ paddingVertical: 8 }} /> : null}
      </Card>

      <View style={wide ? { flexDirection: 'row', flexWrap: 'wrap', gap: 12 } : { gap: 14 }}>
      {week.map(d => (
        <Card key={d.day} style={[{ gap: 2 }, wide && { flexGrow: 1, flexBasis: 240, minHeight: 130, borderColor: d.day === today ? t.accent : t.border }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Text style={{ flex: 1, color: d.day === today ? t.accent : t.text, fontSize: 16, fontWeight: '800' }}>{dayLabel(d.day, today)}</Text>
            {canPlan ? <Button kind="quiet" label="+ Add" onPress={() => setTarget({ recipeId: null, day: d.day })} style={{ paddingVertical: 4, paddingHorizontal: 14 }} /> : null}
          </View>
          {!d.meals.length ? <Text style={{ color: t.muted, fontSize: 13 }}>Nothing planned</Text> : null}
          {d.meals.map(m => (
            <View key={m.entry.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 }}>
              <Pressable style={{ flex: 1 }} accessibilityRole="button" accessibilityLabel={`Open ${m.recipe.name}`} onPress={() => router.push({ pathname: '/recipe/[id]', params: { id: m.recipe.id } })}>
                <Text style={{ color: t.muted, fontSize: 11, fontWeight: '800', textTransform: 'uppercase' }}>{mealLabel(m.entry.meal_type)}</Text>
                <Text style={{ color: t.text, fontSize: 15, fontWeight: '700' }}>{m.recipe.name}</Text>
                <Text style={{ color: t.muted, fontSize: 12 }}>For {m.entry.servings}{m.entry.notes ? ` · ${m.entry.notes}` : ''}</Text>
              </Pressable>
              {canPlan ? <Button kind="quiet" label="✕" onPress={() => { unplan(m.entry.id); }} style={{ paddingVertical: 4, paddingHorizontal: 12 }} /> : null}
            </View>
          ))}
        </Card>
      ))}
      </View>

      {count && canPlan ? (
        <Card style={{ gap: 8 }}>
          <Button label={`Add this week's ingredients to ${activeListName}`} onPress={shop} />
          {notice ? <Text style={{ color: t.muted, fontSize: 13, textAlign: 'center' }}>{notice}</Text> : null}
          <Button kind="danger" label="Clear this week" onPress={() => { clearWeek(start); setNotice(null); }} />
        </Card>
      ) : null}
      <PlanSheet target={target} onClose={() => setTarget(null)} />
    </>
  );
}
