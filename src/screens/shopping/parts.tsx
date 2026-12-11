// The pieces of the shopping list, drawn the way the hub draws them in Home Assistant: aisle headings, rows with a tick
// box and − / + , picture tiles, and the "Left to buy" card.
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { Pressable, View } from 'react-native';
import { Text } from '@/components/text';
import type { Item, Product, Totals } from '@/core/shopping-logic';
import { pictureFor, price } from '@/core/shopping-look';
import { amountText, removesItem } from '@/core/shopping-view';
import { useApp } from '@/data/app-context';
import { useTheme } from '@/theme/theme';

type IconName = keyof typeof MaterialCommunityIcons.glyphMap;

export function Summary({ totals, currency }: { totals: Totals; currency: string }) {
  const t = useTheme();
  const all = totals.left + totals.trolley;
  return (
    <View accessibilityRole="summary" style={{ backgroundColor: t.accent, borderRadius: 24, paddingHorizontal: 20, paddingTop: 18, paddingBottom: 18, gap: 18 }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end' }}>
        <View style={{ flex: 1 }}>
          <Text style={{ color: t.accentInk, fontWeight: '700', fontSize: 13 }}>Left to buy</Text>
          <Text style={{ color: t.accentInk, fontSize: 30, fontWeight: '800' }}>{totals.left}<Text style={{ fontSize: 17, fontWeight: '700' }}>  {totals.left === 1 ? 'item' : 'items'}</Text></Text>
        </View>
        {totals.count ? (
          <View style={{ alignItems: 'flex-end', paddingBottom: 3 }}>
            <Text style={{ color: t.accentInk, fontWeight: '700', fontSize: 13 }}>Estimated</Text>
            <Text style={{ color: t.accentInk, fontSize: 20, fontWeight: '800' }}>{price(totals.total, currency)}</Text>
          </View>
        ) : null}
      </View>
      <View style={{ height: 4, borderRadius: 2, marginHorizontal: 20, backgroundColor: 'rgba(255,255,255,0.35)', overflow: 'hidden' }}>
        <View style={{ width: `${all ? (totals.trolley / all) * 100 : 0}%`, height: 4, backgroundColor: t.accentInk }} />
      </View>
    </View>
  );
}

export function SectionHeader({ name, color, count, open, onToggle }: { name: string; color: string; count: number; open: boolean; onToggle(): void }) {
  const t = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${open ? 'Hide' : 'Show'} ${name}`} accessibilityState={{ expanded: open }} onPress={onToggle}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 40, paddingHorizontal: 4, paddingTop: 8 }}>
      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color }} />
      <Text style={{ color: t.muted, fontSize: 12, fontWeight: '800', letterSpacing: 0.8, textTransform: 'uppercase' }}>{name}</Text>
      <Text style={{ color: t.muted, fontSize: 12, fontWeight: '600', flex: 1 }}>{count}</Text>
      <MaterialCommunityIcons name={open ? 'chevron-down' : 'chevron-right'} size={18} color={t.muted} />
    </Pressable>
  );
}

function Step({ icon, label, onPress }: { icon: IconName; label: string; onPress(): void }) {
  const t = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={4}
      style={({ pressed }) => ({ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.5 : 1 })}>
      <MaterialCommunityIcons name={icon} size={19} color={t.text} />
    </Pressable>
  );
}

type ItemActions = { onCheck(): void; onEdit(): void; onMore(): void; onLess(): void };

/** One item in the list view: tap to tick it off, hold to change it. */
export function ItemRow({ item, currency, showPrice, last, onCheck, onEdit, onMore, onLess }: ItemActions & { item: Item; currency: string; showPrice: boolean; last: boolean }) {
  const t = useTheme();
  const amount = item.checked || !['ea', 'units'].includes(item.unit) ? (amountText(item) || `${item.quantity}`) : '';
  const sub = [amount, showPrice && item.price ? price(item.price * item.quantity, currency) : ''].filter(Boolean).join(' · ');
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: item.checked }} accessibilityLabel={`${item.checked ? 'Put back' : 'Tick off'} ${item.name}`}
      onPress={onCheck} onLongPress={onEdit} delayLongPress={450}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 56, borderBottomWidth: last ? 0 : 1, borderBottomColor: t.border, opacity: pressed ? 0.7 : item.checked ? 0.6 : 1 })}>
      <View style={{ width: 24, height: 24, borderRadius: 7, borderWidth: 2, borderColor: item.checked ? t.accent : t.muted, backgroundColor: item.checked ? t.accent : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
        {item.checked ? <MaterialCommunityIcons name="check-bold" size={15} color={t.accentInk} /> : null}
      </View>
      <View style={{ flex: 1, paddingVertical: 7 }}>
        <Text style={{ color: t.text, fontSize: 17, fontWeight: '500', textDecorationLine: item.checked ? 'line-through' : 'none' }}>{item.name}</Text>
        {sub ? <Text style={{ color: t.muted, fontSize: 13, textDecorationLine: item.checked ? 'line-through' : 'none' }}>{sub}</Text> : null}
        {item.note ? <Text numberOfLines={1} style={{ color: t.muted, fontSize: 12 }}>{item.note.replace('[RM] ', '')}</Text> : null}
      </View>
      {!item.checked ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: t.surface2, borderRadius: 999, padding: 2 }}>
          <Step icon={removesItem(item) ? 'trash-can-outline' : 'minus'} label={`${removesItem(item) ? 'Remove' : 'Less'} ${item.name}`} onPress={onLess} />
          <Text style={{ minWidth: 24, textAlign: 'center', color: t.text, fontWeight: '800', fontSize: 15 }}>{item.quantity}</Text>
          <Step icon="plus" label={`More ${item.name}`} onPress={onMore} />
        </View>
      ) : null}
    </Pressable>
  );
}

/** One "recently used" row: tap to put it back on the list. */
export function RecentRow({ product, currency, showPrice, last, onAdd }: { product: Product; currency: string; showPrice: boolean; last: boolean; onAdd(): void }) {
  const t = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Add ${product.name}`} onPress={onAdd}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 56, borderBottomWidth: last ? 0 : 1, borderBottomColor: t.border, opacity: pressed ? 0.7 : 1 })}>
      <View style={{ width: 24, height: 24, borderRadius: 7, borderWidth: 2, borderStyle: 'dashed', borderColor: t.muted, alignItems: 'center', justifyContent: 'center' }}>
        <MaterialCommunityIcons name="plus" size={15} color={t.muted} />
      </View>
      <Text style={{ color: t.text, fontSize: 17, fontWeight: '500', flex: 1 }}>{product.name}</Text>
      {showPrice && product.price ? <Text style={{ color: t.muted, fontSize: 14, fontWeight: '600' }}>{price(product.price, currency)}</Text> : null}
    </Pressable>
  );
}

export function Picture({ name, category, photo, size }: { name: string; category: string; photo?: string | null; size: number }) {
  const { media } = useApp();
  const picture = pictureFor(name, category, photo ? media(photo) ?? photo : null);
  if (picture.kind === 'emoji') return <Text style={{ fontSize: size * 0.7, lineHeight: size }}>{picture.text}</Text>;
  return <Image source={{ uri: picture.uri }} style={{ width: size, height: size, borderRadius: picture.kind === 'photo' ? 10 : 0 }} contentFit={picture.kind === 'photo' ? 'cover' : 'contain'} />;
}

type TileProps = { width: number; name: string; category: string; photo?: string | null; color: string; sub: string };

function TileBody({ width, name, category, photo, sub }: Omit<TileProps, 'color'>) {
  const t = useTheme();
  return (
    <>
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingTop: 4 }}>
        <Picture name={name} category={category} photo={photo} size={Math.max(30, width * 0.56)} />
      </View>
      <Text numberOfLines={2} style={{ color: t.text, fontSize: 12, fontWeight: '600', textAlign: 'center', paddingHorizontal: 5, lineHeight: 14 }}>{name}</Text>
      {sub ? <Text style={{ color: t.accent, fontSize: 11, fontWeight: '800', textAlign: 'center' }}>{sub}</Text> : null}
    </>
  );
}

const tileStyle = (width: number, surface: string, border: string, pressed: boolean) =>
  ({ width, height: width, borderRadius: 14, borderWidth: 1, borderColor: border, backgroundColor: surface, paddingBottom: 7, opacity: pressed ? 0.7 : 1 }) as const;

/** One item as a tile: tap to tick it off, − takes one away, the number adds one, hold to change it. */
export function Tile({ item, width, color, currency, showPrice, onCheck, onEdit, onMore, onLess }: ItemActions & { item: Item; width: number; color: string; currency: string; showPrice: boolean }) {
  const t = useTheme();
  const badge = { position: 'absolute' as const, top: 6, height: 26, minWidth: 26, borderRadius: 13, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: color };
  return (
    <View style={{ width }}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Tick off ${item.name}`} onPress={onCheck} onLongPress={onEdit} delayLongPress={450}
        style={({ pressed }) => tileStyle(width, t.surface, t.border, pressed)}>
        <TileBody width={width} name={item.name} category={item.category_id} photo={item.image_url} sub={showPrice && item.price ? price(item.price * item.quantity, currency) : ''} />
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={`${removesItem(item) ? 'Remove' : 'Less'} ${item.name}`} onPress={onLess} hitSlop={6} style={[badge, { left: 6, opacity: 0.8 }]}>
        <MaterialCommunityIcons name="minus" size={17} color={t.dark ? '#141416' : '#fff'} />
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={`More ${item.name}, now ${item.quantity}`} onPress={onMore} hitSlop={6} style={[badge, { right: 6, paddingHorizontal: 8 }]}>
        <Text style={{ color: t.dark ? '#141416' : '#fff', fontWeight: '800', fontSize: 13 }}>{item.quantity}</Text>
      </Pressable>
    </View>
  );
}

export function RecentTile({ product, width, color, currency, showPrice, onAdd }: { product: Product; width: number; color: string; currency: string; showPrice: boolean; onAdd(): void }) {
  const t = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Add ${product.name}`} onPress={onAdd} style={({ pressed }) => tileStyle(width, t.surface, t.border, pressed)}>
      <View style={{ position: 'absolute', top: 6, right: 6, width: 26, height: 26, borderRadius: 13, backgroundColor: color, alignItems: 'center', justifyContent: 'center', zIndex: 1 }}>
        <MaterialCommunityIcons name="plus" size={17} color={t.dark ? '#141416' : '#fff'} />
      </View>
      <TileBody width={width} name={product.name} category={product.category_id} sub={showPrice && product.price ? price(product.price, currency) : ''} />
    </Pressable>
  );
}
