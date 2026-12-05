import { useEffect, useState } from 'react';
import { Alert, View } from 'react-native';
import { Body, Button, Chip, Field, Label, Sheet, Stepper } from '@/components/ui';
import { ingredientsToText, parseIngredients, parseSteps, type Recipe } from '@/core/recipes-logic';
import { fetchRecipe } from '@/data/web-import';
import { useRecipeActions } from './actions';
import { Text } from '@/components/text';

const COURSES = ['Breakfast', 'Lunch', 'Dinner', 'Snack', 'Dessert'];

const confirm = (title: string, message: string, onYes: () => void) =>
  Alert.alert(title, message, [{ text: 'Keep', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: onYes }]);

/** Write a recipe (recipe is null) or change one. `undefined` keeps the sheet closed. */
export function RecipeForm({ recipe, onClose, onSaved }: { recipe: Recipe | null | undefined; onClose(): void; onSaved?(r: Recipe): void }) {
  const { add, update, remove } = useRecipeActions();
  const [f, setF] = useState<any>({});
  const set = (patch: Record<string, unknown>) => setF((x: any) => ({ ...x, ...patch }));

  useEffect(() => {
    if (recipe === undefined) return;
    setF({
      name: recipe?.name ?? '', description: recipe?.description ?? '', servings: recipe?.servings ?? 4,
      prep: String(recipe?.prep_time ?? ''), cook: String(recipe?.cook_time ?? ''), tags: (recipe?.tags ?? []).join(', '), courses: recipe?.courses ?? [],
      ingredients: ingredientsToText(recipe?.ingredients ?? []), steps: (recipe?.instructions ?? []).join('\n'), notes: recipe?.notes ?? '',
      image: recipe?.image_url ?? '', source: recipe?.source_url ?? '',
    });
  }, [recipe]);
  if (recipe === undefined) return null;

  const save = async () => {
    const prep = f.prep.trim() ? parseInt(f.prep, 10) : null, cook = f.cook.trim() ? parseInt(f.cook, 10) : null;
    const raw = {
      name: f.name, description: f.description, servings: f.servings, prep_time: prep, cook_time: cook, total_time: prep !== null || cook !== null ? (prep ?? 0) + (cook ?? 0) : null,
      tags: f.tags.split(',').map((t: string) => t.trim()).filter(Boolean), courses: f.courses, ingredients: parseIngredients(f.ingredients),
      instructions: parseSteps(f.steps), notes: f.notes, image_url: f.image, source_url: f.source,
    };
    const saved = recipe ? await update(recipe.id, raw) : await add(raw);
    if (saved) { onSaved?.(saved); onClose(); }
  };

  return (
    <Sheet visible onClose={onClose} title={recipe ? 'Change recipe' : 'New recipe'} full>
      <Field label="Name" value={f.name ?? ''} onChangeText={name => set({ name })} placeholder="e.g. Spaghetti bolognese" maxLength={120} autoCapitalize="sentences" />
      <Field label="About it (optional)" value={f.description ?? ''} onChangeText={description => set({ description })} multiline autoCapitalize="sentences" />
      <Stepper label="Serves" value={f.servings ?? 4} onChange={servings => set({ servings })} min={1} max={100} />
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <View style={{ flex: 1 }}><Field label="Prep (minutes)" value={f.prep ?? ''} onChangeText={prep => set({ prep: prep.replace(/\D/g, '') })} keyboardType="number-pad" /></View>
        <View style={{ flex: 1 }}><Field label="Cook (minutes)" value={f.cook ?? ''} onChangeText={cook => set({ cook: cook.replace(/\D/g, '') })} keyboardType="number-pad" /></View>
      </View>
      <View style={{ gap: 8 }}>
        <Label>Meal</Label>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {COURSES.map(c => <Chip key={c} label={c} on={(f.courses ?? []).includes(c)} onPress={() => set({ courses: (f.courses ?? []).includes(c) ? f.courses.filter((x: string) => x !== c) : [...(f.courses ?? []), c] })} />)}
        </View>
      </View>
      <Field label="Tags (separate with commas)" value={f.tags ?? ''} onChangeText={tags => set({ tags })} placeholder="Quick, Family favourite, Vegetarian" />
      <View style={{ gap: 6 }}>
        <Field label="Ingredients (one per line)" value={f.ingredients ?? ''} onChangeText={ingredients => set({ ingredients })} multiline style={{ minHeight: 130, textAlignVertical: 'top' }}
          placeholder={'500 g beef mince\n2 tbsp olive oil\n1 onion, chopped\nSauce:\n2 cans tomatoes'} />
        <Body muted style={{ fontSize: 12, lineHeight: 16 }}>Start each line with the amount, like "2 cups flour". End a line with a colon to make a heading.</Body>
      </View>
      <Field label="Method (one step per line)" value={f.steps ?? ''} onChangeText={steps => set({ steps })} multiline style={{ minHeight: 130, textAlignVertical: 'top' }} autoCapitalize="sentences" />
      <Field label="Notes (optional)" value={f.notes ?? ''} onChangeText={notes => set({ notes })} multiline autoCapitalize="sentences" />
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Button kind="quiet" label="Cancel" onPress={onClose} style={{ flex: 1 }} />
        <Button label="Save" onPress={save} style={{ flex: 1 }} />
      </View>
      {recipe ? <Button kind="danger" label="Delete this recipe" onPress={() => confirm('Delete this recipe?', `"${recipe.name}" and its place in the meal plan will be removed.`, async () => { if (await remove(recipe.id)) onClose(); })} /> : null}
    </Sheet>
  );
}

/** Add a recipe from a web page. `open` shows the sheet. */
export function ImportSheet({ open, onClose, onSaved }: { open: boolean; onClose(): void; onSaved(r: Recipe): void }) {
  const { add } = useRecipeActions();
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => { if (open) { setUrl(''); setProblem(null); setBusy(false); } }, [open]);
  if (!open) return null;

  const go = async () => {
    setProblem(null);
    setBusy(true);
    try {
      const raw = await fetchRecipe(url);
      const saved = await add(raw);
      if (saved) { onSaved(saved); onClose(); }
    } catch (e) {
      setProblem(e instanceof Error ? e.message : 'Something went wrong');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet visible onClose={onClose} title="Add from a web page">
      <Body muted>Paste the address of a recipe. Most recipe sites work: the app reads the recipe from the page and keeps its own copy, so you can cook from it with no signal.</Body>
      <Field label="Web address" value={url} onChangeText={setUrl} placeholder="https://…" autoCapitalize="none" autoCorrect={false} keyboardType="url" autoFocus />
      {problem ? <Text style={{ color: '#e5484d', fontWeight: '700' }}>{problem}</Text> : null}
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Button kind="quiet" label="Cancel" onPress={onClose} style={{ flex: 1 }} />
        <Button label={busy ? 'Reading…' : 'Add it'} onPress={go} disabled={busy || !url.trim()} style={{ flex: 1 }} />
      </View>
    </Sheet>
  );
}
