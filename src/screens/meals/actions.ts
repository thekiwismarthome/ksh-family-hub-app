import { Alert } from 'react-native';
import * as R from '@/core/recipes-logic';
import { addIngredientsToList } from '@/core/recipe-shopping';
import { ensureList, setActiveList, type ShoppingData } from '@/core/shopping-logic';
import { useApp } from '@/data/app-context';

/** Run a recipe rule against the saved recipes, and say so plainly if it is not allowed. */
export function useRecipeActions() {
  const { recipes, recipesData, shopping, catalog, shoppingData, person } = useApp();
  /** Adults write and change recipes; everyone in the family except guests plans meals, favourites and rates. */
  const canEdit = person?.role === 'adult';
  const canPlan = !!person && person.role !== 'guest';

  async function act<T>(allowed: boolean, fn: (data: R.RecipesData, now: string) => T): Promise<T | null> {
    if (!allowed) { Alert.alert(canPlan ? 'Only a grown-up can change recipes' : 'Switch to a family member to change this'); return null; }
    try {
      return await recipes.mutate(d => fn(d, new Date().toISOString()));
    } catch (e) {
      Alert.alert('That did not work', e instanceof R.RecipeError ? e.message : 'Something went wrong. Please try again.');
      return null;
    }
  }

  return {
    canEdit, canPlan, data: recipesData,
    add: (raw: Record<string, unknown>) => act(canEdit, (d, now) => R.addRecipe(d, raw, now)),
    update: (id: string, raw: Record<string, unknown>) => act(canEdit, (d, now) => R.updateRecipe(d, id, raw, now)),
    remove: (id: string) => act(canEdit, d => R.deleteRecipe(d, id)),
    favourite: (id: string) => act(canPlan, (d, now) => R.toggleFavourite(d, id, now)),
    rate: (id: string, rating: number | null) => act(canPlan, (d, now) => R.setRating(d, id, rating, now)),
    plan: (recipeId: string, day: string, meal: string, servings: number, notes?: string) => act(canPlan, d => R.addPlanEntry(d, recipeId, day, meal, servings, notes)),
    unplan: (entryId: string) => act(canPlan, d => R.removePlanEntry(d, entryId)),
    clearWeek: (weekStart: string) => act(canPlan, d => R.clearPlanWeek(d, weekStart)),
    /** Put ingredients on the active shopping list. Returns the list's name, or null if nothing was added. */
    async toShopping(items: { ingredient: R.Ingredient; factor: number }[]): Promise<string | null> {
      if (!canPlan) { Alert.alert('Switch to a family member to change the shopping list'); return null; }
      const wanted = items.filter(i => !i.ingredient.is_heading);
      if (!wanted.length) { Alert.alert('Nothing to add', 'This recipe has no ingredients.'); return null; }
      try {
        const now = new Date().toISOString();
        return await shopping.mutate((d: ShoppingData) => {
          const list = ensureList(d, now);
          setActiveList(d, list.id);
          addIngredientsToList(d, catalog, list.id, wanted, now);
          return list.name;
        });
      } catch {
        Alert.alert('That did not work', 'Something went wrong adding to the shopping list.');
        return null;
      }
    },
    activeListName: shoppingData.lists.find(l => l.active)?.name ?? 'Shopping',
  };
}
