import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readyDb } from './helpers.ts';
import * as R from '../src/core/recipes-logic.ts';
import { parseRecipeHtml, isoMinutes, decodeEntities, normaliseUrl } from '../src/core/recipe-import.ts';
import { addIngredientsToList, ingredientToItem } from '../src/core/recipe-shopping.ts';
import * as S from '../src/core/shopping-logic.ts';
import { DocStore } from '../src/core/doc-store.ts';
import { setIdGenerator } from '../src/core/chores-logic.ts';

const NOW = '2026-11-25T08:00:00.000Z';
let n = 0;
const fresh = () => { n = 0; setIdGenerator(() => `id${++n}`); return R.emptyRecipes(); };

test('amounts are read and shown the way cooks write them', () => {
  assert.equal(R.parseAmount('2'), 2);
  assert.equal(R.parseAmount('1.5'), 1.5);
  assert.equal(R.parseAmount('1,5'), 1.5);
  assert.equal(R.parseAmount('1/2'), 0.5);
  assert.equal(R.parseAmount('1 1/2'), 1.5);
  assert.equal(R.parseAmount('1½'), 1.5);
  assert.equal(R.parseAmount('½'), 0.5);
  assert.equal(R.parseAmount('a pinch'), null);
  assert.equal(R.parseAmount('1/0'), null);
  assert.equal(R.parseAmount(''), null);
  assert.equal(R.formatAmount(1.5), '1 1/2');
  assert.equal(R.formatAmount(0.333333), '1/3');
  assert.equal(R.formatAmount(2), '2');
  assert.equal(R.formatAmount(2.999), '3');
  assert.equal(R.formatAmount(0.75), '3/4');
  assert.equal(R.formatAmount(2.37), '2 3/8');
  assert.equal(R.formatAmount(2.45), '2.45');
  assert.equal(R.formatAmount(0), '0');
});

test('scaling a recipe to more or fewer servings', () => {
  assert.equal(R.scaleAmount('2', 1.5), '3');
  assert.equal(R.scaleAmount('1 1/2', 2), '3');
  assert.equal(R.scaleAmount('1', 0.5), '1/2');
  assert.equal(R.scaleAmount('2-3', 2), '4–6');
  assert.equal(R.scaleAmount('a pinch', 3), 'a pinch');
  assert.equal(R.scaleAmount('', 3), '');
  assert.equal(R.scaleAmount(null, 3), '');
  assert.equal(R.scaleAmount('250', 4 / 6), '166 2/3');
  const r = { servings: 4 };
  assert.equal(R.scaleFactor(r, 6), 1.5);
  assert.equal(R.scaleFactor({ servings: null }, 6), 1, 'without servings on the recipe there is nothing to scale by');
  assert.equal(R.ingredientText({ name: 'flour', amount: '1 1/2', unit: 'cups', notes: 'sifted' }, 2), '3 cups flour, sifted');
  assert.equal(R.ingredientText({ name: 'Sauce', is_heading: true }, 2), 'Sauce');
  assert.equal(R.ingredientText({ name: 'salt' }, 2), 'salt');
});

test('ingredients typed one per line are understood', () => {
  const p = (s: string) => R.parseIngredientLine(s);
  assert.deepEqual(p('2 cups flour, sifted'), { name: 'flour', amount: '2', unit: 'cups', notes: 'sifted' });
  assert.deepEqual(p('1 1/2 tsp salt'), { name: 'salt', amount: '1 1/2', unit: 'tsp', notes: null });
  assert.deepEqual(p('200g butter'), { name: 'butter', amount: '200', unit: 'g', notes: null });
  assert.deepEqual(p('3 eggs'), { name: 'eggs', amount: '3', unit: null, notes: null });
  assert.deepEqual(p('1,5 kg potatoes'), { name: 'potatoes', amount: '1,5', unit: 'kg', notes: null });
  assert.deepEqual(p('½ cup of milk'), { name: 'milk', amount: '½', unit: 'cup', notes: null });
  assert.deepEqual(p('2-3 cloves garlic'), { name: 'garlic', amount: '2-3', unit: 'cloves', notes: null });
  assert.deepEqual(p('Salt to taste'), { name: 'Salt to taste', amount: null, unit: null, notes: null });
  assert.deepEqual(p('- 2 large carrots'), { name: 'large carrots', amount: '2', unit: null, notes: null });
  assert.deepEqual(p('For the sauce:'), { name: 'For the sauce', is_heading: true });
  assert.deepEqual(p('## Topping'), { name: 'Topping', is_heading: true });
  assert.equal(p('   '), null);
  assert.deepEqual(p('2 cups'), { name: '2 cups', amount: null, unit: null, notes: null }, 'an amount with nothing to buy is kept as the name');
  // and back
  const lines = '2 cups flour, sifted\nFor the sauce:\n3 eggs\nSalt';
  assert.equal(R.ingredientsToText(R.parseIngredients(lines)), lines);
  assert.deepEqual(R.parseSteps('1. Mix\n\n2) Bake  \n  Serve'), ['Mix', 'Bake', 'Serve']);
});

test('a recipe is cleaned, saved, changed and deleted', () => {
  const d = fresh();
  const r = R.addRecipe(d, { name: '  Pancakes ', ingredients: [{ name: 'flour', amount: '1', unit: 'cup' }, { name: '  ' }], instructions: ['Mix', '', 'Fry'], tags: ['Quick', 'quick', ' Breakfast ', ''], servings: '4', prep_time: '10', rating: 9, is_favourite: 1 }, NOW);
  assert.equal(r.name, 'Pancakes');
  assert.equal(r.ingredients.length, 1);
  assert.deepEqual(r.instructions, ['Mix', 'Fry']);
  assert.deepEqual(r.tags, ['Quick', 'Breakfast']);
  assert.equal(r.servings, 4);
  assert.equal(r.prep_time, 10);
  assert.equal(r.rating, null, 'a rating must be 1 to 5');
  assert.equal(r.is_favourite, true);
  assert.throws(() => R.addRecipe(d, { name: '   ' }, NOW), (e: R.RecipeError) => /name/.test(e.message));

  const later = '2026-11-26T08:00:00.000Z';
  const u = R.updateRecipe(d, r.id, { rating: 4, servings: 0, notes: 'Add vanilla' }, later);
  assert.equal(u.rating, 4);
  assert.equal(u.servings, null);
  assert.equal(u.name, 'Pancakes', 'what is not sent is kept');
  assert.equal(u.updated_at, later);
  assert.equal(u.created_at, NOW);
  assert.throws(() => R.updateRecipe(d, 'nope', {}, NOW), (e: R.RecipeError) => e.code === 'not_found');
  assert.equal(R.toggleFavourite(d, r.id, later).is_favourite, false);
  assert.deepEqual(R.allTags(d), ['Breakfast', 'Quick']);

  R.deleteRecipe(d, r.id);
  assert.equal(d.recipes.length, 0);
  assert.throws(() => R.deleteRecipe(d, r.id), (e: R.RecipeError) => e.code === 'not_found');
});

function sample() {
  const d = fresh();
  const mk = (raw: Record<string, any>) => R.addRecipe(d, raw, NOW);
  mk({ name: 'Spaghetti Bolognese', tags: ['Family'], courses: ['Dinner'], cuisine: 'Italian', ingredients: [{ name: 'beef mince', amount: '500', unit: 'g' }, { name: 'tomatoes', amount: '2', unit: 'cans' }], servings: 4, total_time: 60, rating: 5 });
  mk({ name: 'Pancakes', tags: ['Quick', 'Family'], courses: ['Breakfast'], ingredients: [{ name: 'flour', amount: '1', unit: 'cup' }, { name: 'milk', amount: '1', unit: 'cup' }], servings: 4, total_time: 20, rating: 3, is_favourite: true });
  mk({ name: 'Crème brûlée', courses: ['Dessert'], total_time: 90 });
  return d;
}

test('searching finds words in the name, tags, courses and ingredients, all at once', () => {
  const d = sample();
  const names = (q: R.RecipeQuery) => R.searchRecipes(d, q).map(r => r.name);
  assert.deepEqual(names({ text: 'pasta' }), []);
  assert.deepEqual(names({ text: 'bolognese' }), ['Spaghetti Bolognese']);
  assert.deepEqual(names({ text: 'MILK' }), ['Pancakes']);
  assert.deepEqual(names({ text: 'family dinner' }), ['Spaghetti Bolognese']);
  assert.deepEqual(names({ text: 'creme brulee' }), ['Crème brûlée'], 'accents do not get in the way');
  assert.deepEqual(names({ text: 'italian' }), ['Spaghetti Bolognese']);
  assert.deepEqual(names({}), ['Crème brûlée', 'Pancakes', 'Spaghetti Bolognese']);
  assert.deepEqual(names({ tag: 'Quick' }), ['Pancakes']);
  assert.deepEqual(names({ course: 'Dessert' }), ['Crème brûlée']);
  assert.deepEqual(names({ favourites: true }), ['Pancakes']);
  assert.deepEqual(names({ minRating: 4 }), ['Spaghetti Bolognese']);
  assert.deepEqual(names({ sort: 'rating' }), ['Spaghetti Bolognese', 'Pancakes', 'Crème brûlée']);
  assert.deepEqual(names({ sort: 'quickest' }), ['Pancakes', 'Spaghetti Bolognese', 'Crème brûlée']);
});

test('the meal plan: add, order the day, remove, and a deleted recipe leaves it', () => {
  const d = sample();
  const [bolognese, pancakes] = [d.recipes[0], d.recipes[1]];
  R.addPlanEntry(d, bolognese.id, '2026-11-25', 'dinner', 4);
  R.addPlanEntry(d, pancakes.id, '2026-11-25', 'breakfast', '2', 'Sunday treat');
  R.addPlanEntry(d, pancakes.id, '2026-12-02', 'breakfast', 4);
  assert.throws(() => R.addPlanEntry(d, 'nope', '2026-11-25', 'dinner', 4), (e: R.RecipeError) => e.code === 'not_found');
  assert.throws(() => R.addPlanEntry(d, pancakes.id, '2026-02-30', 'dinner', 4), /date/);
  assert.throws(() => R.addPlanEntry(d, pancakes.id, '2026-11-25', 'brunch', 4), /breakfast/);
  assert.throws(() => R.addPlanEntry(d, pancakes.id, '2026-11-25', 'dinner', 0), /Servings/);

  const week = R.planWeek(d, '2026-11-23');
  assert.equal(week.length, 7);
  assert.deepEqual(week[2].meals.map(m => [m.entry.meal_type, m.recipe.name, m.entry.servings]), [['breakfast', 'Pancakes', 2], ['dinner', 'Spaghetti Bolognese', 4]]);
  assert.equal(week[2].meals[0].entry.notes, 'Sunday treat');
  assert.deepEqual(week.flatMap(w => w.meals).length, 2, 'next week is not in this one');

  R.removePlanEntry(d, week[2].meals[1].entry.id);
  assert.throws(() => R.removePlanEntry(d, 'nope'), (e: R.RecipeError) => e.code === 'not_found');
  R.deleteRecipe(d, pancakes.id);
  assert.equal(d.meal_plan.length, 0);

  R.addPlanEntry(d, bolognese.id, '2026-11-23', 'lunch', 1);
  R.addPlanEntry(d, bolognese.id, '2026-11-29', 'lunch', 1);
  R.addPlanEntry(d, bolognese.id, '2026-11-30', 'lunch', 1);
  assert.equal(R.clearPlanWeek(d, '2026-11-23'), 2);
  assert.equal(d.meal_plan.length, 1);
});

test('what the week needs from the shops is scaled to the servings planned', () => {
  const d = sample();
  R.addPlanEntry(d, d.recipes[0].id, '2026-11-25', 'dinner', 8);      // double the bolognese
  R.addPlanEntry(d, d.recipes[1].id, '2026-11-26', 'breakfast', 2);   // half the pancakes
  const need = R.planIngredients(d, '2026-11-23').map(x => R.ingredientText(x.ingredient, x.factor));
  assert.deepEqual(need, ['1000 g beef mince', '4 cans tomatoes', '1/2 cup flour', '1/2 cup milk']);
});

test('ingredients become things to buy', () => {
  assert.deepEqual(ingredientToItem({ name: 'beef mince', amount: '500', unit: 'g' }), { name: 'beef mince', quantity: 500, unit: 'g' });
  assert.deepEqual(ingredientToItem({ name: 'beef mince', amount: '500', unit: 'g' }, 2), { name: 'beef mince', quantity: 1000, unit: 'g' });
  assert.deepEqual(ingredientToItem({ name: 'milk', amount: '1', unit: 'litre' }), { name: 'milk', quantity: 1, unit: 'L' });
  assert.deepEqual(ingredientToItem({ name: 'eggs', amount: '3' }), { name: 'eggs', quantity: 3, unit: 'ea' });
  assert.deepEqual(ingredientToItem({ name: 'flour', amount: '2', unit: 'cups' }), { name: 'flour', note: '2 cups' });
  assert.deepEqual(ingredientToItem({ name: 'flour', amount: '2', unit: 'cups' }, 1.5), { name: 'flour', note: '3 cups' });
  assert.deepEqual(ingredientToItem({ name: 'salt' }), { name: 'salt' });
  assert.deepEqual(ingredientToItem({ name: 'garlic', amount: '2-3', unit: 'cloves' }), { name: 'garlic', note: '2-3 cloves' });
});

test('adding a recipe to a shopping list merges with what is already there', () => {
  const nz = S.catalogFor('NZ');
  const shop = S.emptyShopping();
  const list = S.ensureList(shop, NOW).id;
  S.addItem(shop, nz, list, { name: 'beef mince', quantity: 500, unit: 'g' }, NOW);
  const d = sample();
  const touched = addIngredientsToList(shop, nz, list, [
    { ingredient: d.recipes[0].ingredients[0], factor: 1 }, { ingredient: d.recipes[0].ingredients[1], factor: 1 }, { ingredient: { name: 'Sauce', is_heading: true }, factor: 1 },
  ], NOW);
  assert.equal(touched, 2);
  const items = shop.items[list];
  assert.equal(items.length, 2);
  assert.equal(items.find(i => i.name.toLowerCase() === 'beef mince')!.quantity, 1000);
});

const PAGE = (json: unknown) => `<html><head><title>x</title><script type="application/ld+json">${JSON.stringify(json)}</script></head><body></body></html>`;

test('a recipe is read from the data a recipe web page carries', () => {
  const html = PAGE({
    '@context': 'https://schema.org', '@graph': [{ '@type': 'WebSite', name: 'Site' }, {
      '@type': 'Recipe', name: 'Best &amp; Easiest Pancakes', description: '<p>Fluffy &#39;n&#39; quick.</p>', image: ['https://x/a.jpg', 'https://x/b.jpg'],
      recipeIngredient: ['1 cup all-purpose flour', '2 tbsp sugar', '1 1/2 cups milk', 'pinch of salt'],
      recipeInstructions: [{ '@type': 'HowToStep', text: 'Mix the dry things.' }, { '@type': 'HowToSection', name: 'Cook', itemListElement: [{ '@type': 'HowToStep', text: 'Heat the pan.' }, { '@type': 'HowToStep', text: 'Fry.' }] }],
      prepTime: 'PT10M', cookTime: 'PT1H5M', recipeYield: ['4', '4 servings'], keywords: 'breakfast, quick, Breakfast', recipeCategory: 'Breakfast', recipeCuisine: ['American'],
      nutrition: { '@type': 'NutritionInformation', calories: '250 kcal', proteinContent: '6 g' },
    }],
  });
  const r = parseRecipeHtml(html, 'https://example.com/pancakes') as any;
  assert.equal(r.name, 'Best & Easiest Pancakes');
  assert.equal(r.description, "Fluffy 'n' quick.");
  assert.equal(r.image_url, 'https://x/a.jpg');
  assert.equal(r.source_url, 'https://example.com/pancakes');
  assert.deepEqual(r.ingredients.map((i: R.Ingredient) => R.ingredientText(i)), ['1 cup all-purpose flour', '2 tbsp sugar', '1 1/2 cups milk', 'pinch of salt']);
  assert.deepEqual(r.instructions, ['Mix the dry things.', 'Heat the pan.', 'Fry.']);
  assert.equal(r.prep_time, 10);
  assert.equal(r.cook_time, 65);
  assert.equal(r.total_time, 75);
  assert.equal(r.servings, 4);
  assert.equal(r.servings_text, '4');
  assert.deepEqual(r.tags, ['breakfast', 'quick', 'Breakfast'], 'the page lists them; the recipe keeps them once');
  assert.deepEqual(r.courses, ['Breakfast']);
  assert.equal(r.cuisine, 'American');
  assert.deepEqual(r.nutrition, { calories: '250 kcal', protein: '6 g' });
  // and it can be saved as a recipe
  const saved = R.addRecipe(fresh(), r, NOW);
  assert.equal(saved.name, 'Best & Easiest Pancakes');
  assert.equal(saved.servings, 4);
});

test('pages with the recipe in other shapes, and pages without one', () => {
  const single = parseRecipeHtml(PAGE({ '@type': ['Recipe'], name: 'Soup', recipeInstructions: 'Chop.<br>Boil.\nServe.', recipeYield: 'Serves 6-8', totalTime: 'PT30M' }), 'u') as any;
  assert.deepEqual(single.instructions, ['Chop.', 'Boil.', 'Serve.']);
  assert.equal(single.servings, 6);
  assert.equal(single.total_time, 30);
  const inList = parseRecipeHtml(PAGE([{ '@type': 'Organization' }, { '@type': 'Recipe', name: 'Toast' }]), 'u') as any;
  assert.equal(inList.name, 'Toast');
  assert.deepEqual(inList.ingredients, []);
  assert.throws(() => parseRecipeHtml('<html>nothing</html>', 'u'), /doesn't have a recipe/);
  assert.throws(() => parseRecipeHtml(PAGE({ '@type': 'Article', name: 'News' }), 'u'), /doesn't have a recipe/);
  assert.throws(() => parseRecipeHtml('<script type="application/ld+json">{broken</script>', 'u'), /doesn't have a recipe/);
  assert.throws(() => parseRecipeHtml(PAGE({ '@type': 'Recipe', name: '   ' }), 'u'), /doesn't have a recipe/);
  // a broken block does not stop a later good one
  const both = '<script type="application/ld+json">{oops</script>' + PAGE({ '@type': 'Recipe', name: 'Good' });
  assert.equal((parseRecipeHtml(both, 'u') as any).name, 'Good');
});

test('durations and entities', () => {
  assert.equal(isoMinutes('PT1H30M'), 90);
  assert.equal(isoMinutes('PT45M'), 45);
  assert.equal(isoMinutes('P1DT2H'), 1560);
  assert.equal(isoMinutes('PT0M'), null);
  assert.equal(isoMinutes('soon'), null);
  assert.equal(isoMinutes(''), null);
  assert.equal(isoMinutes(undefined), null);
  assert.equal(decodeEntities('Tom &amp; Jerry &#x2019;s &frac12; &unknown;'), 'Tom & Jerry ’s ½ &unknown;');
});

test('recipes are saved, survive a restart, and a refused change leaves nothing behind', async () => {
  const db = await readyDb();
  const store = new DocStore<R.RecipesData>(db, 'recipes', R.emptyRecipes);
  await store.mutate(d => { R.addRecipe(d, { name: 'Toast' }, NOW); });
  const again = new DocStore<R.RecipesData>(db, 'recipes', R.emptyRecipes);
  await again.load();
  assert.equal(again.data.recipes.length, 1);
  const before = JSON.stringify(store.data);
  await assert.rejects(() => store.mutate(d => { R.addRecipe(d, { name: 'Jam' }, NOW); R.addRecipe(d, { name: '' }, NOW); }), /name/);
  assert.equal(JSON.stringify(store.data), before);
});

test('a typed web address is tidied, and only https pages are fetched', () => {
  assert.equal(normaliseUrl('https://example.com/pancakes'), 'https://example.com/pancakes');
  assert.equal(normaliseUrl('  example.com/pancakes '), 'https://example.com/pancakes');
  assert.equal(normaliseUrl('http://example.com/a'), 'https://example.com/a');
  assert.equal(normaliseUrl('www.example.co.nz'), 'https://www.example.co.nz/');
  assert.equal(normaliseUrl(''), null);
  assert.equal(normaliseUrl('pancakes'), null);
  assert.equal(normaliseUrl('two words.com'), null);
  assert.equal(normaliseUrl('javascript:alert(1)'), null);
  assert.equal(normaliseUrl('file:///etc/passwd'), null);
  assert.equal(normaliseUrl('ftp://example.com/x'), null);
});
