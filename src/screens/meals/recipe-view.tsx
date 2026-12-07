import { useState } from 'react';
import { Alert, Image, Linking, Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Body, Button, Card, Screen, Segmented, Stepper, Title } from '@/components/ui';
import { ingredientText, scaleFactor } from '@/core/recipes-logic';
import { useApp } from '@/data/app-context';
import { useTheme } from '@/theme/theme';
import { useRecipeActions } from './actions';
import { PlanSheet, type PlanTarget } from './plan-sheet';
import { RecipeForm } from './recipe-form';
import { timeLabel } from './index';
import { Text } from '@/components/text';
import { openTimers } from '@/components/timers';
import { methodParts } from '@/core/timers';
import { startTimer } from '@/data/timers';

type Tab = 'ingredients' | 'method' | 'notes';

export function RecipeView({ id }: { id: string }) {
  const t = useTheme();
  const router = useRouter();
  const { recipesData, today, media } = useApp();
  const { width } = useWindowDimensions();
  const { canEdit, canPlan, favourite, rate, toShopping, activeListName } = useRecipeActions();
  const recipe = recipesData.recipes.find(r => r.id === id) ?? null;
  const [tab, setTab] = useState<Tab>('ingredients');
  const [servings, setServings] = useState<number | null>(null);
  const [done, setDone] = useState<number[]>([]);
  const [edit, setEdit] = useState<boolean>(false);
  const [plan, setPlan] = useState<PlanTarget>(null);
  const [notice, setNotice] = useState<string | null>(null);

  if (!recipe) {
    return <Screen title="Recipe" back={() => router.back()}><View style={{ padding: 16 }}><Card><Title>Recipe not found</Title><Body muted>It may have been deleted.</Body></Card></View></Screen>;
  }
  const serves = servings ?? recipe.servings ?? 4;
  const factor = recipe.servings ? scaleFactor(recipe, serves) : 1;
  const items = recipe.ingredients.map(ingredient => ({ ingredient, factor }));

  const shop = async () => {
    const name = await toShopping(items);
    if (name) setNotice(`Added to ${name}.`);
  };

  return (
    <Screen title={recipe.name} back={() => router.back()}>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 40 }}>
        {media(recipe.image_url) ? <Image source={{ uri: media(recipe.image_url)! }} style={{ width: '100%', height: width >= 700 ? 320 : 200, borderRadius: 20, backgroundColor: t.surface2 }} resizeMode="cover" accessibilityLabel={recipe.name} /> : null}

        <Card style={{ gap: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Pressable accessibilityRole="button" accessibilityLabel={recipe.is_favourite ? 'Remove from favourites' : 'Add to favourites'} onPress={() => favourite(recipe.id)} hitSlop={8}>
              <Text style={{ color: recipe.is_favourite ? '#F0555B' : t.muted, fontSize: 28 }}>{recipe.is_favourite ? '♥' : '♡'}</Text>
            </Pressable>
            <View style={{ flexDirection: 'row' }}>
              {[1, 2, 3, 4, 5].map(n => (
                <Pressable key={n} accessibilityRole="button" accessibilityLabel={`Rate ${n} star${n === 1 ? '' : 's'}`} onPress={() => rate(recipe.id, recipe.rating === n ? null : n)} hitSlop={4}>
                  <Text style={{ color: (recipe.rating ?? 0) >= n ? '#F5A524' : t.muted, fontSize: 26 }}>{(recipe.rating ?? 0) >= n ? '★' : '☆'}</Text>
                </Pressable>
              ))}
            </View>
          </View>
          <Text style={{ color: t.muted, fontSize: 13 }}>
            {[recipe.prep_time ? `Prep ${recipe.prep_time} min` : null, recipe.cook_time ? `Cook ${recipe.cook_time} min` : null, timeLabel(recipe) && !(recipe.prep_time && recipe.cook_time) ? timeLabel(recipe) : null, recipe.cuisine, ...recipe.courses].filter(Boolean).join(' · ')}
          </Text>
          {recipe.description ? <Body>{recipe.description}</Body> : null}
          {recipe.tags.length ? <Text style={{ color: t.muted, fontSize: 12 }}>{recipe.tags.map(g => `#${g}`).join('  ')}</Text> : null}
          {recipe.servings ? <Stepper label="Serves" value={serves} onChange={setServings} min={1} max={100} /> : null}
          {recipe.servings && serves !== recipe.servings ? <Text style={{ color: t.muted, fontSize: 12 }}>Amounts changed from the {recipe.servings} the recipe was written for.</Text> : null}
        </Card>

        <Segmented<Tab> value={tab} onChange={setTab} options={[{ id: 'ingredients', label: 'Ingredients' }, { id: 'method', label: 'Method' }, { id: 'notes', label: 'Notes' }]} />

        {tab === 'ingredients' ? (
          <Card style={{ gap: 4 }}>
            {!recipe.ingredients.length ? <Body muted>No ingredients written down.</Body> : null}
            {recipe.ingredients.map((i, n) => i.is_heading
              ? <Text key={n} style={{ color: t.text, fontWeight: '800', fontSize: 15, marginTop: 8 }}>{i.name}</Text>
              : <Text key={n} style={{ color: t.text, fontSize: 16, paddingVertical: 4 }}>• {ingredientText(i, factor)}</Text>)}
            {canPlan && recipe.ingredients.length ? (
              <View style={{ marginTop: 10, gap: 6 }}>
                <Button label={`Add to ${activeListName}`} onPress={shop} />
                {notice ? <Text style={{ color: t.muted, fontSize: 13, textAlign: 'center' }}>{notice}</Text> : null}
              </View>
            ) : null}
          </Card>
        ) : null}

        {tab === 'method' ? (
          <Card style={{ gap: 6 }}>
            {!recipe.instructions.length ? <Body muted>No method written down.</Body> : <Body muted>Tap a step when you have done it. Tap a time to start a timer.</Body>}
            {recipe.instructions.map((s, n) => {
              const ticked = done.includes(n);
              return (
                <Pressable key={n} accessibilityRole="checkbox" accessibilityState={{ checked: ticked }} onPress={() => setDone(d => (d.includes(n) ? d.filter(x => x !== n) : [...d, n]))}
                  style={{ flexDirection: 'row', gap: 12, paddingVertical: 8 }}>
                  <View style={{ width: 28, height: 28, borderRadius: 14, borderWidth: 2, borderColor: t.accent, backgroundColor: ticked ? t.accent : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
                    <Text style={{ color: ticked ? t.accentInk : t.accent, fontWeight: '800' }}>{ticked ? '✓' : n + 1}</Text>
                  </View>
                  <Text style={{ flex: 1, color: t.text, fontSize: 16, lineHeight: 23, opacity: ticked ? 0.5 : 1 }}>
                    {methodParts(s).map((part, i) => part.seconds
                      ? <Text key={i} accessibilityRole="button" accessibilityLabel={`Start a timer for ${part.text}`} suppressHighlighting={false}
                          onPress={() => { startTimer(`${recipe.name} · step ${n + 1}`, part.seconds!, recipe.id); openTimers(); }}
                          style={{ color: t.accent, fontWeight: '800', backgroundColor: t.surface2 }}> ⏱ {part.text} </Text>
                      : part.text)}
                  </Text>
                </Pressable>
              );
            })}
            {recipe.instructions.length ? <Button kind="quiet" label="Timers" onPress={openTimers} /> : null}
          </Card>
        ) : null}

        {tab === 'notes' ? (
          <Card style={{ gap: 8 }}>
            {recipe.notes ? <Body>{recipe.notes}</Body> : <Body muted>No notes.</Body>}
            {recipe.nutrition ? <Text style={{ color: t.muted, fontSize: 13 }}>{Object.entries(recipe.nutrition).map(([k, v]) => `${k}: ${v}`).join(' · ')}</Text> : null}
            {recipe.source_url ? <Button kind="quiet" label="Open the original page" onPress={() => Linking.openURL(recipe.source_url!).catch(() => Alert.alert('Could not open that page'))} /> : null}
          </Card>
        ) : null}

        <View style={{ gap: 10 }}>
          {canPlan ? <Button label="Add to the meal plan" onPress={() => setPlan({ recipeId: recipe.id, day: today, servings: serves })} /> : null}
          {canEdit ? <Button kind="quiet" label="Change this recipe" onPress={() => setEdit(true)} /> : null}
        </View>
      </ScrollView>
      <RecipeForm recipe={edit ? recipe : undefined} onClose={() => setEdit(false)} />
      <PlanSheet target={plan} onClose={() => setPlan(null)} />
    </Screen>
  );
}
