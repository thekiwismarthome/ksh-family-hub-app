// A recipe's page, as in the hub: picture, Favourite / Plan / Edit, times, the scaler, and the Ingredients, Directions, Notes
// and Nutrition tabs.
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useEffect, useState } from 'react';
import { Alert, Linking, Pressable, ScrollView, View } from 'react-native';
import { Text } from '@/components/text';
import { openTimers } from '@/components/timers';
import { Body, Button, Card, Screen, Title } from '@/components/ui';
import { longTime, mealHue, tint, totalMinutes } from '@/core/meals-look';
import { scaleAmount } from '@/core/recipes-logic';
import { methodParts } from '@/core/timers';
import { useApp } from '@/data/app-context';
import { startTimer } from '@/data/timers';
import { useTheme } from '@/theme/theme';
import { useRecipeActions } from './actions';
import { RecipePic, Square, STAR, type IconName } from './parts';
import { PlanSheet, type PlanTarget } from './plan-sheet';
import { RecipeForm } from './recipe-form';

type Tab = 'ingredients' | 'directions' | 'notes' | 'nutrition' | 'photos';

const NUTRITION: { key: string; label: string; unit: string; bold?: boolean; indent?: boolean }[] = [
  { key: 'calories', label: 'Calories', unit: 'kcal', bold: true }, { key: 'fat', label: 'Total Fat', unit: 'g' },
  { key: 'saturated_fat', label: 'Saturated Fat', unit: 'g', indent: true }, { key: 'cholesterol', label: 'Cholesterol', unit: 'mg' },
  { key: 'sodium', label: 'Sodium', unit: 'mg' }, { key: 'carbohydrates', label: 'Total Carbohydrate', unit: 'g' },
  { key: 'fiber', label: 'Dietary Fiber', unit: 'g', indent: true }, { key: 'sugar', label: 'Total Sugars', unit: 'g', indent: true },
  { key: 'protein', label: 'Protein', unit: 'g' },
];

const times = (n: number) => `×${Number.isInteger(n) ? n : n.toFixed(2).replace(/0$/, '')}`;

export function RecipeView({ id, onBack }: { id: string; onBack: () => void }) {
  const t = useTheme();
  const { recipesData, today, media } = useApp();
  const { canEdit, canPlan, favourite, rate, toShopping, activeListName } = useRecipeActions();
  const recipe = recipesData.recipes.find(r => r.id === id) ?? null;
  const [tab, setTab] = useState<Tab>('ingredients');
  const [mult, setMult] = useState(1);
  const [done, setDone] = useState<number[]>([]);
  const [edit, setEdit] = useState(false);
  const [plan, setPlan] = useState<PlanTarget>(null);
  const [awake, setAwake] = useState(false);
  const [picking, setPicking] = useState(false);
  const [chosen, setChosen] = useState<number[]>([]);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!awake) return;
    void activateKeepAwakeAsync('recipe').catch(() => undefined);
    return () => { void deactivateKeepAwake('recipe').catch(() => undefined); };
  }, [awake]);

  const back = onBack;
  if (!recipe) {
    return (
      <Screen title="Meals"><View style={{ padding: 16 }}><Card><Title>Recipe not found</Title><Body muted>It may have been deleted.</Body>
        <View style={{ marginTop: 10 }}><Button kind="quiet" label="Back to Meals" onPress={back} /></View></Card></View></Screen>
    );
  }

  const photo = media(recipe.image_url);
  const min = totalMinutes(recipe);
  const calc = (recipe.prep_time ?? 0) + (recipe.cook_time ?? 0);
  const ingredients = recipe.ingredients;
  const realIdx = ingredients.map((i, n) => (i.is_heading ? -1 : n)).filter(n => n >= 0);
  const nutrition = recipe.nutrition ?? {};
  const hasNutrition = NUTRITION.some(f => nutrition[f.key] != null && nutrition[f.key] !== '');
  const tabs: { id: Tab; label: string }[] = [
    { id: 'ingredients', label: 'Ingredients' }, { id: 'directions', label: 'Directions' }, { id: 'notes', label: 'Notes' }, { id: 'nutrition', label: 'Nutrition' },
    ...(recipe.photos.length ? [{ id: 'photos' as const, label: 'Photos' }] : []),
  ];

  const addToList = async () => {
    const items = chosen.sort((a, b) => a - b).map(n => ({ ingredient: ingredients[n], factor: mult }));
    const name = await toShopping(items);
    if (name) { setNotice(`Added to ${name}.`); setPicking(false); setChosen([]); }
  };

  const action = (icon: IconName, label: string, onPress: () => void, active?: boolean) => (
    <Pressable key={label} accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => ({ alignItems: 'center', gap: 6, opacity: pressed ? 0.7 : 1 })}>
      <View style={{ width: 58, height: 52, borderRadius: 16, backgroundColor: t.surface2, alignItems: 'center', justifyContent: 'center' }}>
        <MaterialCommunityIcons name={icon} size={24} color={active ? HEARTISH : t.accent} />
      </View>
      <Text style={{ color: active ? HEARTISH : t.muted, fontSize: 11.5, fontWeight: '700' }}>{label}</Text>
    </Pressable>
  );
  const stat = (label: string, value: string) => (
    <View key={label} style={{ backgroundColor: t.surface, borderRadius: 14, borderWidth: 1, borderColor: t.border, paddingHorizontal: 16, paddingVertical: 10, alignItems: 'center', minWidth: 84 }}>
      <Text style={{ color: t.muted, fontSize: 10.5, fontWeight: '700', letterSpacing: 0.6, textTransform: 'uppercase' }}>{label}</Text>
      <Text style={{ color: t.text, fontSize: 16, fontWeight: '800' }}>{value}</Text>
    </View>
  );
  const chips = (label: string, items: string[], kind: 'breakfast' | 'lunch' | 'dinner') => items.length ? (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
      <Text style={{ color: t.muted, fontSize: 13, fontWeight: '600', width: 78 }}>{label}:</Text>
      {items.map(v => <View key={v} style={{ backgroundColor: tint(mealHue(kind, t.dark), 0.2), borderRadius: 999, paddingHorizontal: 12, paddingVertical: 5 }}><Text style={{ color: mealHue(kind, t.dark), fontWeight: '800', fontSize: 13 }}>{v}</Text></View>)}
    </View>
  ) : null;

  return (
    <Screen title="Meals" max={840}>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 40, gap: 14 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Square icon="arrow-left" label="Back" onPress={back} />
          <View style={{ flex: 1 }} />
          <View style={{ flexDirection: 'row' }}>
            {[1, 2, 3, 4, 5].map(n => (
              <Pressable key={n} accessibilityRole="button" accessibilityLabel={`Rate ${n} star${n === 1 ? '' : 's'}`} disabled={!canPlan} onPress={() => { void rate(recipe.id, recipe.rating === n ? null : n); }} hitSlop={3}>
                <MaterialCommunityIcons name={(recipe.rating ?? 0) >= n ? 'star' : 'star-outline'} size={26} color={(recipe.rating ?? 0) >= n ? STAR : t.muted} />
              </Pressable>
            ))}
          </View>
          <Square icon={awake ? 'eye-outline' : 'eye-off-outline'} label="Keep screen awake" on={awake} onPress={() => setAwake(a => !a)} />
        </View>

        <View style={{ height: 210, borderRadius: 22, overflow: 'hidden', backgroundColor: t.surface2 }}>
          {photo ? <Image source={{ uri: photo }} contentFit="cover" cachePolicy="memory-disk" style={{ width: '100%', height: '100%' }} accessibilityLabel={recipe.name} /> : <RecipePic recipe={recipe} fill />}
          <View style={{ position: 'absolute', top: 12, right: 12 }}>
            <Pressable accessibilityRole="button" accessibilityLabel={recipe.is_favourite ? 'Remove from favourites' : 'Add to favourites'} onPress={() => { void favourite(recipe.id); }}
              style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.92)', alignItems: 'center', justifyContent: 'center' }}>
              <MaterialCommunityIcons name={recipe.is_favourite ? 'heart' : 'heart-outline'} size={22} color={recipe.is_favourite ? '#C4262E' : '#555'} />
            </Pressable>
          </View>
        </View>

        <Text accessibilityRole="header" style={{ color: t.text, fontSize: 28, fontWeight: '800', letterSpacing: -0.3 }}>{recipe.name}</Text>
        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 18 }}>
          {action(recipe.is_favourite ? 'heart' : 'heart-outline', 'Favourite', () => { void favourite(recipe.id); }, recipe.is_favourite)}
          {canPlan ? action('calendar-plus', 'Plan', () => setPlan({ recipeId: recipe.id, day: today, servings: Math.max(1, Math.round((recipe.servings ?? 4) * mult)) })) : null}
          {recipe.source_url ? action('open-in-new', 'Source', () => { Linking.openURL(recipe.source_url!).catch(() => Alert.alert('Could not open that page')); }) : null}
          {canEdit ? action('pencil-outline', 'Edit', () => setEdit(true)) : null}
        </View>
        {recipe.description ? <Text style={{ color: t.muted, fontSize: 15, lineHeight: 22 }}>{recipe.description}</Text> : null}

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          {recipe.prep_time ? stat('Prep', longTime(recipe.prep_time)) : null}
          {recipe.cook_time ? stat('Cook', longTime(recipe.cook_time)) : null}
          {min && min !== calc ? stat('Total', longTime(min)) : recipe.prep_time && recipe.cook_time ? stat('Total', longTime(min)) : null}
          {recipe.servings ? stat('Serves', recipe.servings_text || String(recipe.servings)) : null}
        </View>
        {chips('Course', recipe.courses, 'dinner')}
        {chips('Category', recipe.categories, 'breakfast')}
        {chips('Collection', recipe.collections, 'lunch')}

        {recipe.servings ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <MaterialCommunityIcons name="silverware-fork-knife" size={20} color={t.muted} />
            <Square icon="minus" label="Fewer servings" onPress={() => setMult(m => Math.max(0.25, Math.round((m - 0.25) * 4) / 4))} />
            <View style={{ minWidth: 54, height: 40, borderRadius: 12, backgroundColor: t.surface2, alignItems: 'center', justifyContent: 'center' }}>
              <Text accessibilityLabel={`${times(mult)} the recipe`} style={{ color: t.text, fontWeight: '800', fontSize: 15 }}>{times(mult)}</Text>
            </View>
            <Square icon="plus" label="More servings" onPress={() => setMult(m => Math.round((m + 0.25) * 4) / 4)} />
          </View>
        ) : null}

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }} accessibilityRole="tablist">
          {tabs.map(x => (
            <Pressable key={x.id} accessibilityRole="tab" accessibilityState={{ selected: tab === x.id }} onPress={() => setTab(x.id)}
              style={{ height: 42, paddingHorizontal: 20, borderRadius: 999, justifyContent: 'center', backgroundColor: tab === x.id ? t.text : t.surface2 }}>
              <Text style={{ color: tab === x.id ? t.bg : t.text, fontWeight: '800', fontSize: 14 }}>{x.label}</Text>
            </Pressable>
          ))}
        </ScrollView>

        {tab === 'ingredients' ? (
          <View style={{ gap: 12 }}>
            {!ingredients.length ? <Text style={{ color: t.muted, textAlign: 'center', paddingVertical: 20 }}>No ingredients listed.</Text> : (
              <View style={{ backgroundColor: t.surface, borderRadius: 20, borderWidth: 1, borderColor: t.border, paddingVertical: 6 }}>
                {ingredients.map((i, n) => {
                  if (i.is_heading) return <Text key={n} style={{ color: t.text, fontWeight: '800', fontSize: 15, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 4 }}>{i.name}</Text>;
                  const amount = `${scaleAmount(i.amount, mult)} ${i.unit ?? ''}`.trim();
                  const on = chosen.includes(n);
                  return (
                    <Pressable key={n} disabled={!picking} accessibilityRole={picking ? 'checkbox' : undefined} accessibilityState={picking ? { checked: on } : undefined}
                      onPress={() => setChosen(c => (c.includes(n) ? c.filter(x => x !== n) : [...c, n]))}
                      style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 11 }}>
                      {picking ? (
                        <View style={{ width: 24, height: 24, borderRadius: 8, borderWidth: 2, borderColor: on ? t.accent : t.border, backgroundColor: on ? t.accent : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
                          {on ? <MaterialCommunityIcons name="check" size={16} color={t.accentInk} /> : null}
                        </View>
                      ) : null}
                      <Text style={{ color: t.accent, fontWeight: '800', fontSize: 16, width: 78 }}>{amount}</Text>
                      <Text style={{ flex: 1, color: t.text, fontSize: 16 }}>{i.name}{i.notes ? <Text style={{ color: t.muted, fontStyle: 'italic' }}> ({i.notes})</Text> : null}</Text>
                    </Pressable>
                  );
                })}
              </View>
            )}
            {canPlan && ingredients.length ? (
              picking ? (
                <View style={{ gap: 10 }}>
                  <View style={{ flexDirection: 'row', gap: 10 }}>
                    <Button kind="quiet" label="Select All" onPress={() => setChosen(realIdx)} style={{ flex: 1 }} fit />
                    <Button kind="quiet" label="Clear All" onPress={() => setChosen([])} style={{ flex: 1 }} fit />
                  </View>
                  <View style={{ flexDirection: 'row', gap: 10 }}>
                    <Button kind="quiet" label="Cancel" onPress={() => { setPicking(false); setChosen([]); }} style={{ flex: 1 }} />
                    <Button label={chosen.length ? `Add (${chosen.length}) to ${activeListName}` : 'Add'} onPress={addToList} disabled={!chosen.length} style={{ flex: 2 }} fit />
                  </View>
                </View>
              ) : (
                <>
                  <Pressable accessibilityRole="button" onPress={() => { setPicking(true); setChosen(realIdx); setNotice(null); }}
                    style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 50, borderRadius: 16, backgroundColor: t.accent, opacity: pressed ? 0.85 : 1 })}>
                    <MaterialCommunityIcons name="cart-plus" size={22} color={t.accentInk} />
                    <Text style={{ color: t.accentInk, fontWeight: '800', fontSize: 16 }}>Add to Shopping List</Text>
                  </Pressable>
                  {notice ? <Text accessibilityLiveRegion="polite" style={{ color: t.muted, textAlign: 'center' }}>{notice}</Text> : null}
                </>
              )
            ) : null}
          </View>
        ) : null}

        {tab === 'directions' ? (
          !recipe.instructions.length ? <Text style={{ color: t.muted, textAlign: 'center', paddingVertical: 20 }}>No directions listed.</Text> : (
            <View style={{ gap: 4 }}>
              {recipe.instructions.map((s, n) => {
                const ticked = done.includes(n);
                return (
                  <View key={n} style={{ flexDirection: 'row', gap: 14, paddingVertical: 10 }}>
                    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: ticked }} accessibilityLabel={`Step ${n + 1}`} onPress={() => setDone(d => (d.includes(n) ? d.filter(x => x !== n) : [...d, n]))}
                      style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: ticked ? t.accent : tint(t.accent, 0.2), alignItems: 'center', justifyContent: 'center' }}>
                      {ticked ? <MaterialCommunityIcons name="check" size={18} color={t.accentInk} /> : <Text style={{ color: t.accent, fontWeight: '800' }}>{n + 1}</Text>}
                    </Pressable>
                    <Text style={{ flex: 1, color: t.text, fontSize: 16, lineHeight: 24, opacity: ticked ? 0.5 : 1 }}>
                      {methodParts(s).map((part, i) => part.seconds
                        ? <Text key={i} accessibilityRole="button" accessibilityLabel={`Start a timer for ${part.text}`}
                            onPress={() => { startTimer(`${recipe.name} · step ${n + 1}`, part.seconds!, recipe.id); openTimers(); }}
                            style={{ color: t.accent, fontWeight: '800', backgroundColor: tint(t.accent, 0.16) }}> ⏱ {part.text} </Text>
                        : part.text)}
                    </Text>
                  </View>
                );
              })}
            </View>
          )
        ) : null}

        {tab === 'notes' ? <Text style={{ color: recipe.notes ? t.text : t.muted, fontSize: 16, lineHeight: 24, textAlign: recipe.notes ? 'left' : 'center', paddingVertical: recipe.notes ? 0 : 20 }}>{recipe.notes || 'No notes.'}</Text> : null}

        {tab === 'nutrition' ? (
          !hasNutrition ? <Text style={{ color: t.muted, textAlign: 'center', paddingVertical: 20 }}>No nutrition info.</Text> : (
            <View style={{ backgroundColor: t.surface, borderRadius: 20, borderWidth: 1, borderColor: t.border, padding: 16 }}>
              <Text style={{ color: t.text, fontSize: 20, fontWeight: '800' }}>Nutrition Facts</Text>
              <Text style={{ color: t.muted, fontSize: 13, marginBottom: 8 }}>{recipe.servings ? `Per serving (${recipe.servings_text || recipe.servings})` : 'Per serving'}</Text>
              <View style={{ height: 4, backgroundColor: t.text, borderRadius: 2 }} />
              {NUTRITION.filter(f => nutrition[f.key] != null && nutrition[f.key] !== '').map(f => (
                <View key={f.key} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 9, paddingLeft: f.indent ? 18 : 0, borderBottomWidth: 1, borderBottomColor: t.border }}>
                  <Text style={{ color: t.text, fontSize: 15, fontWeight: f.bold ? '800' : '500' }}>{f.label}</Text>
                  <Text style={{ color: t.text, fontSize: 15, fontWeight: '700' }}>{String(nutrition[f.key])}{f.unit === 'kcal' ? '' : <Text style={{ color: t.muted, fontWeight: '500' }}> {f.unit}</Text>}</Text>
                </View>
              ))}
            </View>
          )
        ) : null}

        {tab === 'photos' ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {recipe.photos.map(p => { const u = media(p); return u ? <Image key={p} source={{ uri: u }} contentFit="cover" style={{ width: '48.5%', aspectRatio: 1.3, borderRadius: 14, backgroundColor: t.surface2 }} /> : null; })}
          </View>
        ) : null}
      </ScrollView>
      <RecipeForm recipe={edit ? recipe : undefined} onClose={() => setEdit(false)} />
      <PlanSheet target={plan} onClose={() => setPlan(null)} />
    </Screen>
  );
}

const HEARTISH = '#FF8A8F';
