// The recipes and meal plan document on the phone (see doc-store.ts for how changes are kept safe).
import type { Db } from './db.ts';
import { emptyRecipes, type RecipesData } from './recipes-logic.ts';
import { DocStore } from './doc-store.ts';

export class RecipesStore extends DocStore<RecipesData> {
  constructor(db: Db) { super(db, 'recipes', emptyRecipes); }
}
