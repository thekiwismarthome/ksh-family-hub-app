import { useMemo, useState } from 'react';
import { Image, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Body, Button, Card, Chip, Screen, Segmented, Title } from '@/components/ui';
import { WhoButton, WhoSheet } from '@/components/who-sheet';
import { dayLabel } from '@/core/chores-view';
import { addDays, monday } from '@/core/dates';
import { allTags, planIngredients, planWeek, searchRecipes, type Recipe, type RecipeQuery } from '@/core/recipes-logic';
import { useApp } from '@/data/app-context';
import { useTheme } from '@/theme/theme';
import { useRecipeActions } from './actions';
import { ImportSheet, RecipeForm } from './recipe-form';
import { PlanSheet, mealLabel, type PlanTarget } from './plan-sheet';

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
  return (
    <Screen title="Meals" right={<WhoButton onPress={() => setWho(true)} />}>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 120 }} keyboardShouldPersistTaps="handled">
        <Segmented<Tab> value={tab} onChange={setTab} options={[{ id: 'recipes', label: 'Recipes' }, { id: 'planner', label: 'Meal plan' }]} />
        {tab === 'recipes' ? <RecipesTab /> : <PlannerTab />}
      </ScrollView>
      <WhoSheet visible={who} onClose={() => setWho(false)} />
    </Screen>
  );
}

function RecipesTab() {
  const t = useTheme();
  const router = useRouter();
  const { recipesData, media } = useApp();
  const { canEdit } = useRecipeActions();
  const [text, setText] = useState('');
  const [tag, setTag] = useState<string | null>(null);
  const [favs, setFavs] = useState(false);
  const [sort, setSort] = useState<NonNullable<RecipeQuery['sort']>>('name');
  const [form, setForm] = useState<Recipe | null | undefined>(undefined);
  const [importing, setImporting] = useState(false);
  const tags = useMemo(() => allTags(recipesData).slice(0, 12), [recipesData]);
  const list = useMemo(() => searchRecipes(recipesData, { text, tag, favourites: favs, sort }), [recipesData, text, tag, favs, sort]);
  const open = (r: Recipe) => router.push({ pathname: '/recipe/[id]', params: { id: r.id } });

  return (
    <>
      <TextInput value={text} onChangeText={setText} placeholder="Search recipes, ingredients, tags" placeholderTextColor={t.muted} accessibilityLabel="Search recipes"
        style={{ color: t.text, backgroundColor: t.surface, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 11, fontSize: 16, borderWidth: 1, borderColor: t.border }} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        <Chip label="All" on={!tag && !favs} onPress={() => { setTag(null); setFavs(false); }} />
        <Chip label="♥ Favourites" on={favs} onPress={() => setFavs(v => !v)} />
        {tags.map(g => <Chip key={g} label={g} on={tag === g} onPress={() => setTag(tag === g ? null : g)} />)}
      </ScrollView>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {SORTS.map(s => <Chip key={s.id} label={s.label} on={sort === s.id} onPress={() => setSort(s.id)} />)}
      </ScrollView>

      {!recipesData.recipes.length ? (
        <Card style={{ gap: 8 }}>
          <Title>No recipes yet</Title>
          <Body muted>{canEdit ? 'Add one from a web page, or write your own. Recipes are kept on this phone, so they work with no signal.' : 'A grown-up can add recipes.'}</Body>
        </Card>
      ) : !list.length ? (
        <Card><Body muted>No recipe matches that.</Body></Card>
      ) : list.map(r => (
        <Pressable key={r.id} accessibilityRole="button" accessibilityLabel={`Open ${r.name}`} onPress={() => open(r)}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: t.surface, borderRadius: 18, padding: 10, borderWidth: 1, borderColor: t.border }}>
          {media(r.image_url) ? <Image source={{ uri: media(r.image_url)! }} style={{ width: 64, height: 64, borderRadius: 12, backgroundColor: t.surface2 }} />
            : <View style={{ width: 64, height: 64, borderRadius: 12, backgroundColor: t.surface2, alignItems: 'center', justifyContent: 'center' }}><Text style={{ fontSize: 28 }}>🍽️</Text></View>}
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={{ color: t.text, fontSize: 16, fontWeight: '800' }} numberOfLines={2}>{r.name}</Text>
            <Text style={{ color: t.muted, fontSize: 12 }}>{[timeLabel(r), r.servings ? `serves ${r.servings}` : null, r.courses[0]].filter(Boolean).join(' · ')}</Text>
            {r.rating ? <Text style={{ color: '#F5A524', fontSize: 13 }}>{stars(r.rating)}</Text> : null}
          </View>
          {r.is_favourite ? <Text style={{ color: '#F0555B', fontSize: 20 }}>♥</Text> : null}
        </Pressable>
      ))}

      {canEdit ? (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button label="Add from a web page" onPress={() => setImporting(true)} style={{ flex: 1, paddingHorizontal: 8 }} />
          <Button kind="quiet" label="Write one" onPress={() => setForm(null)} style={{ flex: 1, paddingHorizontal: 8 }} />
        </View>
      ) : null}
      <RecipeForm recipe={form} onClose={() => setForm(undefined)} onSaved={open} />
      <ImportSheet open={importing} onClose={() => setImporting(false)} onSaved={open} />
    </>
  );
}

function PlannerTab() {
  const t = useTheme();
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

      {week.map(d => (
        <Card key={d.day} style={{ gap: 2 }}>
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
