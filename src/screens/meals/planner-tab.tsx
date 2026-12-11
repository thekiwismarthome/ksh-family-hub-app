// The Planner tab, as in the hub: the week's days along the top, the chosen day and the one after it below, one row for
// each meal with its own colour and icon.
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { Text } from '@/components/text';
import { Button } from '@/components/ui';
import { addDays, monday } from '@/core/dates';
import { mealHue, mealIcon, plannerTime, SLOTS, tint, totalMinutes } from '@/core/meals-look';
import { MEAL_TYPES, planIngredients, planWeek, type MealType } from '@/core/recipes-logic';
import { useApp } from '@/data/app-context';
import { useTheme } from '@/theme/theme';
import { useRecipeActions } from './actions';
import { RecipePic, type IconName } from './parts';
import { PlanSheet, mealLabel, type PlanTarget } from './plan-sheet';

const dayName = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short' }).toUpperCase();
const dayNum = (d: string) => String(Number(d.slice(8)));
const longDay = (d: string, today: string) => {
  const text = new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short' });
  return d === today ? `Today · ${text}` : text;
};

export function PlannerTab({ onOpen }: { onOpen(id: string): void }) {
  const t = useTheme();
  const { recipesData, today } = useApp();
  const { canPlan, unplan, clearWeek, toShopping, activeListName } = useRecipeActions();
  const [start, setStart] = useState(monday(today));
  const [selected, setSelected] = useState(today);
  const [target, setTarget] = useState<PlanTarget>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const week = useMemo(() => planWeek(recipesData, start), [recipesData, start]);
  const count = week.reduce((n, d) => n + d.meals.length, 0);
  const thisWeek = start === monday(today);
  useEffect(() => { setSelected(thisWeek ? today : start); }, [start, thisWeek, today]);

  const idx = Math.max(0, week.findIndex(d => d.day === selected));
  const shown = [week[idx], week[idx + 1]].filter(Boolean);
  const month = new Date(`${start}T12:00:00`).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });

  const nav = (icon: IconName, label: string, onPress: () => void) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 14, backgroundColor: t.surface2, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.7 : 1 })}>
      <MaterialCommunityIcons name={icon} size={24} color={t.text} />
    </Pressable>
  );
  const round = (icon: IconName, label: string, onPress: () => void, accent: boolean) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={4}
      style={({ pressed }) => ({ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: accent ? tint(t.accent, 0.18) : 'transparent', opacity: pressed ? 0.6 : 1 })}>
      <MaterialCommunityIcons name={icon} size={20} color={accent ? t.accent : t.muted} />
    </Pressable>
  );

  const slot = (day: string, meal: MealType, entries: typeof week[number]['meals'], last: boolean) => {
    const hue = mealHue(meal, t.dark);
    const icon = mealIcon(meal) as IconName;
    const border = last ? {} : { borderBottomWidth: 1, borderBottomColor: t.border };
    if (!entries.length) {
      return (
        <View key={meal} style={[{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14, paddingHorizontal: 16 }, border]}>
          <View style={{ width: 46, height: 46, borderRadius: 14, backgroundColor: tint(hue, 0.18), alignItems: 'center', justifyContent: 'center' }}><MaterialCommunityIcons name={icon} size={24} color={hue} /></View>
          <View style={{ flex: 1 }}>
            <Text style={{ color: t.muted, fontSize: 11, fontWeight: '800', letterSpacing: 0.8, textTransform: 'uppercase' }}>{mealLabel(meal)}</Text>
            <Text style={{ color: t.muted, fontSize: 16, fontWeight: '600' }}>Nothing planned</Text>
          </View>
          {canPlan ? round('plus', `Add ${mealLabel(meal)}`, () => setTarget({ recipeId: null, day, meal }), true) : null}
        </View>
      );
    }
    return (
      <View key={meal} style={border}>
        {entries.map((m, i) => {
          const min = totalMinutes(m.recipe);
          const sub = [min ? plannerTime(min) : '', m.entry.servings ? `serves ${m.entry.servings}` : ''].filter(Boolean).join(' · ');
          return (
            <View key={m.entry.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12, paddingHorizontal: 16 }}>
              <Pressable accessibilityRole="button" accessibilityLabel={`Open ${m.recipe.name}`} onPress={() => onOpen(m.recipe.id)} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 14 }}>
                {m.recipe.image_url
                  ? <RecipePic recipe={m.recipe} size={46} radius={14} />
                  : <View style={{ width: 46, height: 46, borderRadius: 14, backgroundColor: tint(hue, 0.18), alignItems: 'center', justifyContent: 'center' }}><MaterialCommunityIcons name={icon} size={24} color={hue} /></View>}
                <View style={{ flex: 1 }}>
                  <Text style={{ color: t.muted, fontSize: 11, fontWeight: '800', letterSpacing: 0.8, textTransform: 'uppercase', minHeight: 14 }}>{i === 0 ? mealLabel(meal) : ''}</Text>
                  <Text numberOfLines={1} style={{ color: t.text, fontSize: 16, fontWeight: '800' }}>{m.recipe.name}</Text>
                  {sub ? <Text numberOfLines={1} style={{ color: t.muted, fontSize: 12.5 }}>{sub}</Text> : null}
                </View>
              </Pressable>
              {canPlan && i === entries.length - 1 ? round('plus', `Add another ${mealLabel(meal)}`, () => setTarget({ recipeId: null, day, meal }), false) : null}
              {canPlan ? round('close', `Remove ${m.recipe.name}`, () => { void unplan(m.entry.id); }, false) : null}
            </View>
          );
        })}
      </View>
    );
  };

  const shop = async () => {
    const name = await toShopping(planIngredients(recipesData, start));
    if (name) setNotice(`Added this week's ingredients to ${name}.`);
  };

  return (
    <>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 40, gap: 14 }} keyboardShouldPersistTaps="handled">
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 4 }}>
          {nav('chevron-left', 'Previous week', () => setStart(addDays(start, -7)))}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Text accessibilityRole="header" style={{ color: t.text, fontSize: 18, fontWeight: '800' }}>{month}</Text>
            {thisWeek
              ? <View style={{ backgroundColor: tint(t.accent, 0.2), borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 }}><Text style={{ color: t.accent, fontSize: 12, fontWeight: '800' }}>This week</Text></View>
              : <Pressable accessibilityRole="button" onPress={() => setStart(monday(today))} hitSlop={8}><Text style={{ color: t.accent, fontSize: 14, fontWeight: '800' }}>Today</Text></Pressable>}
          </View>
          {nav('chevron-right', 'Next week', () => setStart(addDays(start, 7)))}
        </View>

        <View accessibilityRole="tablist" style={{ flexDirection: 'row', gap: 6 }}>
          {week.map(d => {
            const on = d.day === selected;
            return (
              <Pressable key={d.day} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={longDay(d.day, today)} onPress={() => setSelected(d.day)}
                style={{ flex: 1, alignItems: 'center', gap: 2, paddingVertical: 9, borderRadius: 14, backgroundColor: on ? t.text : 'transparent' }}>
                <Text style={{ color: on ? t.bg : t.muted, fontSize: 10.5, fontWeight: '700', letterSpacing: 0.4 }}>{dayName(d.day)}</Text>
                <Text style={{ color: on ? t.bg : t.text, fontSize: 17, fontWeight: '800' }}>{dayNum(d.day)}</Text>
                <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: d.meals.length || d.day === today ? (on ? t.bg : t.accent) : 'transparent' }} />
              </Pressable>
            );
          })}
        </View>

        {shown.map((d, i) => {
          const extra = MEAL_TYPES.filter(m => !SLOTS.includes(m) && d.meals.some(x => x.entry.meal_type === m));
          const slots = [...SLOTS, ...extra];
          return (
            <View key={d.day} style={{ gap: 10 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 4 }}>
                <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: i ? mealHue('breakfast', t.dark) : t.accent }} />
                <Text style={{ color: t.muted, fontSize: 12, fontWeight: '800', letterSpacing: 0.8, textTransform: 'uppercase' }}>{longDay(d.day, today)}</Text>
              </View>
              <View style={{ backgroundColor: t.surface, borderRadius: 22, borderWidth: 1, borderColor: t.border, overflow: 'hidden' }}>
                {slots.map((m, n) => slot(d.day, m, d.meals.filter(x => x.entry.meal_type === m), n === slots.length - 1))}
              </View>
            </View>
          );
        })}

        {count && canPlan ? (
          <View style={{ gap: 8, marginTop: 4 }}>
            <Button label={`Add this week's ingredients to ${activeListName}`} onPress={shop} />
            {notice ? <Text style={{ color: t.muted, fontSize: 13, textAlign: 'center' }}>{notice}</Text> : null}
            <Pressable accessibilityRole="button" onPress={() => { void clearWeek(start); setNotice(null); }} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 44 }}>
              <MaterialCommunityIcons name="calendar-remove-outline" size={18} color="#E5636B" />
              <Text style={{ color: '#E5636B', fontWeight: '700', fontSize: 14 }}>Clear this week</Text>
            </Pressable>
          </View>
        ) : null}
      </ScrollView>
      <PlanSheet target={target} onClose={() => setTarget(null)} />
    </>
  );
}
