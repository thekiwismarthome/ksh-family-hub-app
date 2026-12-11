// The Lists tab: "My Lists", one card each, as in the hub.
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Pressable, View } from 'react-native';
import { Text } from '@/components/text';
import { listTotals, type ShoppingList } from '@/core/shopping-logic';
import { LIST_COLOURS, price } from '@/core/shopping-look';
import { useTheme } from '@/theme/theme';
import { useShoppingActions } from './actions';

type IconName = keyof typeof MaterialCommunityIcons.glyphMap;

export function ListsTab({ onOpen, onNew, onChange }: { onOpen(id: string): void; onNew(): void; onChange(list: ShoppingList): void }) {
  const t = useTheme();
  const { data, catalog } = useShoppingActions();
  const colours = LIST_COLOURS[t.dark ? 'dark' : 'light'];
  return (
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingTop: 6 }}>
        <Text accessibilityRole="header" style={{ color: t.text, fontSize: 26, fontWeight: '800', flex: 1 }}>My Lists</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="New list" onPress={onNew}
          style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: t.accent, borderRadius: 12, paddingHorizontal: 16, paddingVertical: 11, opacity: pressed ? 0.8 : 1 })}>
          <MaterialCommunityIcons name="plus" size={18} color={t.accentInk} />
          <Text style={{ color: t.accentInk, fontWeight: '800', fontSize: 14 }}>New List</Text>
        </Pressable>
      </View>
      {data.lists.map((l, i) => {
        const totals = listTotals(data, l.id);
        // a list made in Home Assistant carries an icon name there; the cart emoji stands in for it on the phone
        const ha = (l as { ha_icon?: string }).ha_icon?.replace(/^mdi:/, '');
        const icon = l.icon === '🛒' ? ((ha && ha in MaterialCommunityIcons.glyphMap ? ha : 'cart') as IconName) : null;
        return (
          <Pressable key={l.id} accessibilityRole="button" accessibilityState={{ selected: l.active }} accessibilityLabel={`Open ${l.name}`} onPress={() => onOpen(l.id)}
            style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderRadius: 18, borderWidth: l.active ? 2 : 1, borderColor: l.active ? t.accent : t.border, backgroundColor: t.surface, opacity: pressed ? 0.8 : 1 })}>
            <View style={{ width: 44, height: 44, borderRadius: 12, backgroundColor: colours[i % colours.length], alignItems: 'center', justifyContent: 'center' }}>
              {icon ? <MaterialCommunityIcons name={icon} size={24} color="#fff" /> : <Text style={{ fontSize: 22 }}>{l.icon}</Text>}
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text numberOfLines={1} style={{ color: t.text, fontSize: 17, fontWeight: '700' }}>{l.name}</Text>
              <Text style={{ color: t.muted, fontSize: 14, fontWeight: '600' }}>{totals.left} · {catalog.currency} {price(totals.total, catalog.currency)}</Text>
            </View>
            {l.active ? (
              <View style={{ backgroundColor: t.surface2, borderRadius: 7, paddingHorizontal: 9, paddingVertical: 4 }}>
                <Text style={{ color: t.accent, fontSize: 11, fontWeight: '800' }}>Active</Text>
              </View>
            ) : null}
            <Pressable accessibilityRole="button" accessibilityLabel={`Change ${l.name}`} onPress={() => onChange(l)} hitSlop={8} style={{ padding: 6 }}>
              <MaterialCommunityIcons name="dots-vertical" size={22} color={t.muted} />
            </Pressable>
          </Pressable>
        );
      })}
    </View>
  );
}
