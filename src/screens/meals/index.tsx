// Meals, laid out like the hub's page in Home Assistant: Recipes, Planner and Timers tabs, with the list/tiles toggle,
// keep-screen-awake, New Recipe and Settings beside them.
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { BackHandler, Pressable, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Text } from '@/components/text';
import { Screen } from '@/components/ui';
import { TimersTab } from '@/components/timers';
import type { Recipe } from '@/core/recipes-logic';
import { useTheme } from '@/theme/theme';
import { useRecipeActions } from './actions';
import { NewRecipe } from './new-recipe';
import { PlannerTab } from './planner-tab';
import { RecipeForm } from './recipe-form';
import { RecipeView } from './recipe-view';
import { RecipesTab } from './recipes-tab';
import { MealsSettings } from './settings-sheet';
import { Square, type IconName } from './parts';
import { useMealsPrefs, useRecentRecipes } from './prefs';

type Tab = 'recipes' | 'planner' | 'timers';
const TABS: { id: Tab; label: string; icon: IconName }[] = [
  { id: 'recipes', label: 'Recipes', icon: 'book-open-page-variant-outline' },
  { id: 'planner', label: 'Planner', icon: 'calendar-outline' },
  { id: 'timers', label: 'Timers', icon: 'timer-outline' },
];

export function MealsScreen() {
  const t = useTheme();
  const router = useRouter();
  // an open recipe lives inside this tab (?recipe=<id>), so the menu stays put and Meals stays lit
  const { recipe: openId } = useLocalSearchParams<{ recipe?: string }>();
  const opened = openId ? String(openId) : null;
  const close = useCallback(() => router.setParams({ recipe: undefined }), [router]);
  const { canEdit } = useRecipeActions();
  const [prefs, setPrefs] = useMealsPrefs();
  const [recent, seen] = useRecentRecipes();
  const [tab, setTab] = useState<Tab>('recipes');
  const [settings, setSettings] = useState(false);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState<Recipe | null | undefined>(undefined);

  // "Keep screen awake" holds only while Meals is the page being looked at
  useFocusEffect(useCallback(() => {
    if (!prefs.keepAwake) return;
    void activateKeepAwakeAsync('meals').catch(() => undefined);
    return () => { void deactivateKeepAwake('meals').catch(() => undefined); };
  }, [prefs.keepAwake]));

  const openById = (id: string) => { seen(id); router.setParams({ recipe: id }); };
  const open = (r: Recipe) => openById(r.id);

  // the phone's back button closes an open recipe first
  useFocusEffect(useCallback(() => {
    if (!opened) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { close(); return true; });
    return () => sub.remove();
  }, [opened, close]));

  const tiles = prefs.view === 'tile';

  if (opened) return <RecipeView key={opened} id={opened} onBack={close} />;

  return (
    <Screen title="Meals" max={1180}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingBottom: 12 }}>
        {TABS.map(x => {
          const on = tab === x.id;
          return on ? (
            <Pressable key={x.id} accessibilityRole="tab" accessibilityState={{ selected: true }} onPress={() => setTab(x.id)}
              style={{ paddingHorizontal: 16, height: 40, justifyContent: 'center', borderRadius: 999, backgroundColor: t.accent }}>
              <Text style={{ color: t.accentInk, fontWeight: '800', fontSize: 14 }}>{x.label}</Text>
            </Pressable>
          ) : <Square key={x.id} icon={x.icon} label={x.label} onPress={() => setTab(x.id)} />;
        })}
        <View style={{ flex: 1 }} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
        {tab === 'recipes' ? <Square icon={tiles ? 'view-agenda-outline' : 'view-grid-outline'} label={tiles ? 'Show as list' : 'Show as tiles'} onPress={() => setPrefs({ view: tiles ? 'list' : 'tile' })} /> : null}
        <Square icon={prefs.keepAwake ? 'eye-outline' : 'eye-off-outline'} label="Keep screen awake" on={prefs.keepAwake} onPress={() => setPrefs({ keepAwake: !prefs.keepAwake })} />
        {tab === 'recipes' && canEdit ? <Square icon="plus" label="New Recipe" accent onPress={() => setCreating(true)} /> : null}
        <View style={{ width: 1, height: 28, backgroundColor: t.border }} />
        <Pressable accessibilityRole="button" accessibilityLabel="Settings" onPress={() => setSettings(true)}
          style={({ pressed }) => ({ width: 40, height: 40, borderRadius: 20, borderWidth: 1, borderColor: t.border, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.7 : 1 })}>
          <MaterialCommunityIcons name="cog-outline" size={22} color={t.muted} />
        </Pressable>
        </View>
      </View>

      {tab === 'recipes' ? <RecipesTab prefs={prefs} recent={recent} onOpen={open} onPlanTonight={() => setTab('planner')} />
        : tab === 'planner' ? <PlannerTab onOpen={openById} />
        : <TimersTab />}

      <MealsSettings visible={settings} prefs={prefs} onChange={setPrefs} onClose={() => setSettings(false)} />
      <NewRecipe open={creating} onClose={() => setCreating(false)} onManual={() => setForm(null)} onSaved={open} />
      <RecipeForm recipe={form} onClose={() => setForm(undefined)} onSaved={open} />
    </Screen>
  );
}
