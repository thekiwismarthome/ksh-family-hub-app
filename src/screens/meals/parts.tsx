// The pieces of Meals, drawn the way the hub draws them in Home Assistant: the little square buttons, recipe rows and tiles,
// the "Tonight" card and the section headings.
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { Pressable, View } from 'react-native';
import { Text } from '@/components/text';
import { shortTime, totalMinutes } from '@/core/meals-look';
import type { Recipe } from '@/core/recipes-logic';
import { useApp } from '@/data/app-context';
import { useTheme } from '@/theme/theme';

export type IconName = keyof typeof MaterialCommunityIcons.glyphMap;
export const STAR = '#F5A524';
export const HEART = '#FF8A8F';

/** A 40-pixel rounded square with an icon (the buttons beside the Recipes / Planner tabs). */
export function Square({ icon, label, onPress, on, accent, dot }: { icon: IconName; label: string; onPress(): void; on?: boolean; accent?: boolean; dot?: boolean }) {
  const t = useTheme();
  const bg = accent ? t.accent : on ? t.border : t.surface2;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={on === undefined ? undefined : { selected: on }} onPress={onPress}
      style={({ pressed }) => ({ width: 40, height: 40, borderRadius: 12, backgroundColor: bg, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.7 : 1 })}>
      <MaterialCommunityIcons name={icon} size={22} color={accent ? t.accentInk : t.text} />
      {dot ? <View style={{ position: 'absolute', top: 7, right: 7, width: 8, height: 8, borderRadius: 4, backgroundColor: t.accent }} /> : null}
    </Pressable>
  );
}

/** The recipe's picture, or a plate on a soft colour when it has none. */
export function RecipePic({ recipe, size, radius = 14, fill }: { recipe: Pick<Recipe, 'id' | 'image_url'>; size?: number; radius?: number; fill?: boolean }) {
  const t = useTheme();
  const { media } = useApp();
  const uri = media(recipe.image_url);
  const box = fill ? { width: '100%' as const, height: '100%' as const } : { width: size, height: size, borderRadius: radius };
  return uri
    ? <Image source={{ uri }} recyclingKey={recipe.id} contentFit="cover" cachePolicy="memory-disk" style={[box, { backgroundColor: t.surface2 }]} />
    : <View style={[box, { backgroundColor: t.surface2, alignItems: 'center', justifyContent: 'center' }]}>
        <MaterialCommunityIcons name="food" size={fill ? 40 : (size ?? 56) * 0.5} color={t.muted} />
      </View>;
}

export function Heart({ on, onPress, name, floating }: { on: boolean; onPress(): void; name: string; floating?: boolean }) {
  const t = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={on ? `Remove ${name} from favourites` : `Add ${name} to favourites`} accessibilityState={{ selected: on }} onPress={onPress} hitSlop={8}
      style={floating ? { position: 'absolute', top: 8, right: 8, width: 30, height: 30, borderRadius: 15, backgroundColor: 'rgba(30,30,34,0.55)', alignItems: 'center', justifyContent: 'center' } : { padding: 8 }}>
      <MaterialCommunityIcons name={on ? 'heart' : 'heart-outline'} size={floating ? 17 : 24} color={on ? HEART : floating ? '#fff' : t.muted} />
    </Pressable>
  );
}

const courseOf = (r: Recipe) => r.courses[0] || r.category || '';
const rate = (n: number) => n.toFixed(1);

export function RecipeRow({ recipe, last, onOpen, onFavourite }: { recipe: Recipe; last: boolean; onOpen(): void; onFavourite(): void }) {
  const t = useTheme();
  const min = totalMinutes(recipe);
  const meta = [courseOf(recipe), min ? shortTime(min) : ''].filter(Boolean);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Open ${recipe.name}`} onPress={onOpen}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 10, paddingHorizontal: 4, borderBottomWidth: last ? 0 : 1, borderBottomColor: t.border, opacity: pressed ? 0.75 : 1 })}>
      <RecipePic recipe={recipe} size={56} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text numberOfLines={1} style={{ color: t.text, fontSize: 16, fontWeight: '800' }}>{recipe.name}</Text>
        <Text numberOfLines={1} style={{ color: t.muted, fontSize: 13 }}>
          {meta.join('  ·  ')}
          {recipe.rating ? <Text>{meta.length ? '  ·  ' : ''}<Text style={{ color: STAR }}>★</Text> <Text style={{ color: STAR, fontWeight: '700' }}>{rate(recipe.rating)}</Text></Text> : null}
        </Text>
      </View>
      <Heart on={recipe.is_favourite} onPress={onFavourite} name={recipe.name} />
    </Pressable>
  );
}

function Chip({ icon, text, colour }: { icon: IconName; text: string; colour?: string }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: t.surface2, borderRadius: 8, paddingHorizontal: 6, paddingVertical: 3 }}>
      <MaterialCommunityIcons name={icon} size={12} color={colour ?? t.muted} />
      <Text style={{ color: colour ?? t.muted, fontSize: 11.5, fontWeight: '600' }}>{text}</Text>
    </View>
  );
}

export function RecipeTile({ recipe, width, onOpen, onFavourite }: { recipe: Recipe; width: number; onOpen(): void; onFavourite(): void }) {
  const t = useTheme();
  const min = totalMinutes(recipe);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Open ${recipe.name}`} onPress={onOpen}
      style={({ pressed }) => ({ width, backgroundColor: t.surface, borderRadius: 18, borderWidth: 1, borderColor: t.border, overflow: 'hidden', opacity: pressed ? 0.8 : 1 })}>
      <View style={{ width: '100%', aspectRatio: 1.3 }}>
        <RecipePic recipe={recipe} fill />
        <Heart on={recipe.is_favourite} onPress={onFavourite} name={recipe.name} floating />
      </View>
      <View style={{ padding: 10, gap: 3 }}>
        {courseOf(recipe) ? <Text numberOfLines={1} style={{ color: t.muted, fontSize: 10.5, fontWeight: '800', letterSpacing: 0.6, textTransform: 'uppercase' }}>{courseOf(recipe)}</Text> : null}
        <Text numberOfLines={2} style={{ color: t.text, fontSize: 14.5, fontWeight: '800' }}>{recipe.name}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginTop: 3 }}>
          {min ? <Chip icon="clock-outline" text={shortTime(min)} /> : null}
          {recipe.servings ? <Chip icon="account-group-outline" text={String(recipe.servings)} /> : null}
          {recipe.rating ? <Chip icon="star" text={rate(recipe.rating)} colour={STAR} /> : null}
        </View>
      </View>
    </Pressable>
  );
}

/** "FAVOURITES 3" with a chevron when the section can be folded away (the list view). */
export function SectionHead({ label, count, open, onToggle }: { label: string; count: number; open?: boolean; onToggle?(): void }) {
  const t = useTheme();
  const body = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 36, paddingHorizontal: 4, paddingTop: 6 }}>
      <Text style={{ color: t.muted, fontSize: 12, fontWeight: '800', letterSpacing: 0.8, textTransform: 'uppercase' }}>{label}</Text>
      <Text style={{ color: t.muted, fontSize: 12, fontWeight: '600', flex: 1 }}>{count}</Text>
      {onToggle ? <MaterialCommunityIcons name={open ? 'chevron-down' : 'chevron-right'} size={18} color={t.muted} /> : null}
    </View>
  );
  return onToggle
    ? <Pressable accessibilityRole="button" accessibilityLabel={`${open ? 'Hide' : 'Show'} ${label}`} accessibilityState={{ expanded: !!open }} onPress={onToggle}>{body}</Pressable>
    : body;
}

/** Tonight's dinner, with the progress through the week's dinners. */
export function Tonight({ recipe, day, planned, servings, onCook, onPlan }: { recipe: Recipe | null; day: string; planned: number; servings: number | null; onCook(): void; onPlan(): void }) {
  const t = useTheme();
  const min = recipe ? totalMinutes(recipe) : null;
  return (
    <View style={{ backgroundColor: t.accent, borderRadius: 24, padding: 18, gap: 12 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Text style={{ color: t.accentInk, fontSize: 12.5, fontWeight: '700' }}>Tonight · {day}</Text>
        <Text style={{ color: t.accentInk, fontSize: 12.5, fontWeight: '700' }}>{planned} of 7 dinners planned</Text>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ flex: 1 }}>
          <Text numberOfLines={2} style={{ color: t.accentInk, fontSize: 27, fontWeight: '800' }}>{recipe ? recipe.name : 'Nothing planned'}</Text>
          <Text style={{ color: t.accentInk, fontSize: 13, fontWeight: '600' }}>
            {recipe ? [min ? shortTime(min) : '', servings ? `serves ${servings}` : ''].filter(Boolean).join(' · ') : 'Pick a recipe for tonight'}
          </Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={recipe ? `Cook ${recipe.name}` : 'Plan tonight'} onPress={recipe ? onCook : onPlan}
          style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: t.accentInk, borderRadius: 999, paddingHorizontal: 22, paddingVertical: 12, opacity: pressed ? 0.8 : 1 })}>
          {recipe ? <MaterialCommunityIcons name="play" size={18} color={t.accent} /> : null}
          <Text style={{ color: t.accent, fontWeight: '800', fontSize: 15 }}>{recipe ? 'Cook' : 'Plan'}</Text>
        </Pressable>
      </View>
      <View style={{ height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.35)', overflow: 'hidden' }}>
        <View style={{ width: `${(planned / 7) * 100}%`, height: 4, backgroundColor: t.accentInk }} />
      </View>
    </View>
  );
}
