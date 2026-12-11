import { useEffect, useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Body, Button, Chip, Field, Label, Sheet, Stepper } from '@/components/ui';
import { DatePick } from '@/components/date-pick';
import { MEAL_TYPES, searchRecipes, type MealType } from '@/core/recipes-logic';
import { useApp } from '@/data/app-context';
import { useTheme } from '@/theme/theme';
import { useRecipeActions } from './actions';
import { Text } from '@/components/text';

/** `servings` is what the person had already chosen on the recipe page; without it the recipe's own number is used. */
export type PlanTarget = { recipeId: string | null; day: string; servings?: number; meal?: MealType } | null;

const MEAL_LABEL: Record<MealType, string> = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner', snack: 'Snack', dessert: 'Dessert' };
export const mealLabel = (m: MealType): string => MEAL_LABEL[m];

/** Put a recipe on the meal plan. With no recipe yet (`recipeId` null) it starts by choosing one. `null` keeps the sheet closed. */
export function PlanSheet({ target, onClose }: { target: PlanTarget; onClose(): void }) {
  const t = useTheme();
  const { recipesData } = useApp();
  const { plan } = useRecipeActions();
  const [recipeId, setRecipeId] = useState<string | null>(null);
  const [day, setDay] = useState('');
  const [meal, setMeal] = useState<MealType>('dinner');
  const [servings, setServings] = useState(4);
  const [find, setFind] = useState('');
  useEffect(() => {
    if (!target) return;
    setRecipeId(target.recipeId); setDay(target.day); setFind(''); setMeal(target.meal ?? 'dinner');
    const r = recipesData.recipes.find(x => x.id === target.recipeId);
    setServings(target.servings ?? r?.servings ?? 4);
  }, [target]);
  const results = useMemo(() => searchRecipes(recipesData, { text: find }).slice(0, 8), [recipesData, find]);
  if (!target) return null;
  const chosen = recipesData.recipes.find(r => r.id === recipeId) ?? null;

  const save = async () => { if (chosen && await plan(chosen.id, day, meal, servings)) onClose(); };
  return (
    <Sheet visible onClose={onClose} title="Add to the meal plan">
      {!chosen ? (
        <>
          <Field label="Which recipe?" value={find} onChangeText={setFind} placeholder="Search your recipes" autoFocus />
          {results.map(r => (
            <Pressable key={r.id} accessibilityRole="button" accessibilityLabel={`Choose ${r.name}`} onPress={() => { setRecipeId(r.id); setServings(r.servings ?? 4); }}
              style={{ paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: t.border }}>
              <Text style={{ color: t.text, fontSize: 16, fontWeight: '700' }}>{r.name}</Text>
            </Pressable>
          ))}
          {!results.length ? <Body muted>{recipesData.recipes.length ? 'No recipe matches that.' : 'Add a recipe first.'}</Body> : null}
          <Button kind="quiet" label="Cancel" onPress={onClose} />
        </>
      ) : (
        <>
          <Text style={{ color: t.text, fontSize: 18, fontWeight: '800' }}>{chosen.name}</Text>
          <DatePick label="Day" value={day} onChange={setDay} />
          <View style={{ gap: 8 }}>
            <Label>Meal</Label>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {MEAL_TYPES.map(m => <Chip key={m} label={MEAL_LABEL[m]} on={meal === m} onPress={() => setMeal(m)} />)}
            </View>
          </View>
          <Stepper label="Servings" value={servings} onChange={setServings} min={1} max={100} />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button kind="quiet" label={target.recipeId ? 'Cancel' : 'Back'} onPress={() => (target.recipeId ? onClose() : setRecipeId(null))} style={{ flex: 1 }} />
            <Button label="Add" onPress={save} style={{ flex: 1 }} />
          </View>
        </>
      )}
    </Sheet>
  );
}
