import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEFAULT_MEALS_PREFS, facets, filterRecipes, hasActiveFilter, longTime, NO_FILTER, parseMealsPrefs, plannerTime, recipeSections, recentRecipes, shortTime, tint, totalMinutes } from '../src/core/meals-look.ts';
import { cleanRecipe, emptyRecipes } from '../src/core/recipes-logic.ts';

const now = '2026-12-12T00:00:00.000Z';
const data = emptyRecipes();
for (const raw of [
  { name: 'Butter chicken', courses: ['Dinner'], categories: ['Mains'], is_favourite: true, rating: 5, prep_time: 15, cook_time: 35, ingredients: [{ name: 'Chicken thigh' }] },
  { name: 'Lamb shanks', courses: ['Dinner'], categories: ['Mains'], rating: 4, total_time: 200 },
  { name: 'Pavlova', courses: ['Dessert'], categories: ['Baking'], collections: ['Christmas'], is_favourite: true, rating: 5, total_time: 120 },
  { name: 'Greek salad', courses: ['Lunch'], rating: 3, total_time: 10 },
]) data.recipes.push(cleanRecipe(raw, now));
const id = (name: string) => data.recipes.find(r => r.name === name)!.id;
const names = (l: { name: string }[]) => l.map(r => r.name);

test('minutes in words, the three ways the hub shows them', () => {
  assert.equal(shortTime(50), '50m'); assert.equal(shortTime(120), '2h'); assert.equal(shortTime(200), '3h 20m'); assert.equal(shortTime(null), '');
  assert.equal(longTime(15), '15 min'); assert.equal(longTime(90), '1h 30m');
  assert.equal(plannerTime(50), '50 min'); assert.equal(plannerTime(200), '3 h 20 min');
  assert.equal(totalMinutes(data.recipes[0]), 50);
});

test('Courses, Categories and Collections combine: any of the picked values within one, all of them across', () => {
  assert.deepEqual(names(filterRecipes(data, { ...NO_FILTER, mode: 'courses', courses: ['Dinner'] }, [], 12)), ['Butter chicken', 'Lamb shanks']);
  assert.deepEqual(names(filterRecipes(data, { ...NO_FILTER, courses: ['Dinner', 'Lunch'] }, [], 12)), ['Butter chicken', 'Lamb shanks', 'Greek salad']);
  assert.deepEqual(names(filterRecipes(data, { ...NO_FILTER, courses: ['Dinner'], categories: ['Baking'] }, [], 12)), []);
  assert.deepEqual(names(filterRecipes(data, { ...NO_FILTER, collections: ['Christmas'] }, [], 12)), ['Pavlova']);
});

test('search, Favourites, Recent, minimum rating and the sorts', () => {
  assert.deepEqual(names(filterRecipes(data, { ...NO_FILTER, text: 'chicken' }, [], 12)), ['Butter chicken']);
  assert.deepEqual(names(filterRecipes(data, { ...NO_FILTER, mode: 'favourites' }, [], 12)), ['Butter chicken', 'Pavlova']);
  assert.deepEqual(names(filterRecipes(data, { ...NO_FILTER, mode: 'recent' }, [id('Greek salad'), 'gone', id('Pavlova')], 12)), ['Greek salad', 'Pavlova']);
  assert.deepEqual(names(filterRecipes(data, { ...NO_FILTER, mode: 'recent' }, [id('Greek salad'), id('Pavlova')], 1)), ['Greek salad']);
  assert.deepEqual(names(filterRecipes(data, { ...NO_FILTER, stars: 4 }, [], 12)), ['Butter chicken', 'Lamb shanks', 'Pavlova']);
  assert.deepEqual(names(filterRecipes(data, { ...NO_FILTER, sort: 'time' }, [], 12)), ['Greek salad', 'Butter chicken', 'Pavlova', 'Lamb shanks']);
  assert.deepEqual(names(filterRecipes(data, { ...NO_FILTER, sort: 'name' }, [], 12)), ['Butter chicken', 'Greek salad', 'Lamb shanks', 'Pavlova']);
  assert.deepEqual(names(filterRecipes(data, { ...NO_FILTER, sort: 'rating' }, [], 12)).slice(0, 2), ['Butter chicken', 'Pavlova']);
  assert.equal(hasActiveFilter(NO_FILTER), false); assert.equal(hasActiveFilter({ ...NO_FILTER, stars: 2 }), true);
});

test('the filter sheet counts what is in use', () => {
  const f = facets(data);
  assert.deepEqual(f.courses, [['Dessert', 1], ['Dinner', 2], ['Lunch', 1]]);
  assert.deepEqual(f.collections, [['Christmas', 1]]);
});

test('favourites come first only when nothing narrows the list', () => {
  const all = filterRecipes(data, NO_FILTER, [], 12);
  const s = recipeSections(all, NO_FILTER, true);
  assert.deepEqual(s.map(x => [x.label, names(x.items)]), [['Favourites', ['Butter chicken', 'Pavlova']], ['All Recipes', ['Lamb shanks', 'Greek salad']]]);
  assert.deepEqual(recipeSections(all, NO_FILTER, false).map(x => x.label), ['All Recipes']);
  const searching = { ...NO_FILTER, text: 'a' };
  assert.equal(recipeSections(filterRecipes(data, searching, [], 12), searching, true).length, 1);
  const fav = { ...NO_FILTER, mode: 'favourites' as const };
  assert.deepEqual(recipeSections(filterRecipes(data, fav, [], 12), fav, true).map(x => x.label), ['']);
  assert.deepEqual(recipeSections([], NO_FILTER, true), []);
});

test('recently opened recipes skip ones that are gone', () => {
  assert.deepEqual(names(recentRecipes(data, ['x', id('Lamb shanks')], 5)), ['Lamb shanks']);
});

test('saved view settings come back as they were, and bad ones are ignored', () => {
  assert.deepEqual(parseMealsPrefs(undefined), DEFAULT_MEALS_PREFS);
  assert.deepEqual(parseMealsPrefs({ view: 'tile', keepAwake: true, favourites: false, recentCount: 24 }), { view: 'tile', keepAwake: true, favourites: false, recentCount: 24 });
  assert.equal(parseMealsPrefs({ recentCount: 7, view: 'grid' }).recentCount, 12);
  assert.equal(tint('#FFB454', 0.2), 'rgba(255,180,84,0.2)');
});
