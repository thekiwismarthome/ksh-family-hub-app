import { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Body, Button, Card, Chip, Screen, Title } from '@/components/ui';
import { listTotals, searchProducts, suggestions, type Item, type Product, type ShoppingList } from '@/core/shopping-logic';
import { amountText, moneyText, shoppingView } from '@/core/shopping-view';
import { useTheme } from '@/theme/theme';
import { useShoppingActions } from './actions';
import { ItemForm, ListForm } from './forms';

type IconName = keyof typeof MaterialCommunityIcons.glyphMap;

export function ShoppingScreen() {
  const t = useTheme();
  const { list, data, catalog, add, check, untickAll, clearTicked, selectList } = useShoppingActions();
  const [text, setText] = useState('');
  const [editing, setEditing] = useState<Item | null>(null);
  const [listForm, setListForm] = useState<ShoppingList | null | undefined>(undefined);
  const [showTrolley, setShowTrolley] = useState(true);

  const view = useMemo(() => (list ? shoppingView(data, catalog, list.id) : { aisles: [], trolley: [] }), [data, catalog, list]);
  const totals = list ? listTotals(data, list.id) : null;
  const typed = text.trim();
  const offers = useMemo<Product[]>(() => {
    if (!list) return [];
    return typed ? searchProducts(data, catalog, typed, 6) : suggestions(data, catalog, list.id, 10);
  }, [data, catalog, list, typed]);

  if (!list) return <Screen title="Shopping"><View /></Screen>;

  const addTyped = async () => { if (typed && await add({ name: typed })) setText(''); };
  const addProduct = async (p: Product) => { if (await add({ name: p.name, productId: p.id })) setText(''); };
  const exact = offers.some(p => p.name.toLowerCase() === typed.toLowerCase());

  const row = (item: Item, ticked: boolean) => {
    const bits = [amountText(item), item.note, item.estimated_total !== null ? moneyText(item.estimated_total, '') : null].filter(Boolean).join(' · ');
    return (
      <View key={item.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 }}>
        <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: ticked }} accessibilityLabel={`${ticked ? 'Put back' : 'Tick off'} ${item.name}`} hitSlop={6}
          onPress={() => check(item.id, !ticked)}
          style={{ width: 34, height: 34, borderRadius: 17, borderWidth: 2, borderColor: t.accent, backgroundColor: ticked ? t.accent : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
          {ticked ? <Text style={{ color: t.accentInk, fontWeight: '800' }}>✓</Text> : null}
        </Pressable>
        <Pressable style={{ flex: 1 }} onPress={() => setEditing(item)} accessibilityRole="button" accessibilityLabel={`Change ${item.name}`}>
          <Text style={{ color: t.text, fontSize: 16, fontWeight: '700', textDecorationLine: ticked ? 'line-through' : 'none', opacity: ticked ? 0.55 : 1 }}>{item.name}</Text>
          {bits ? <Text style={{ color: t.muted, fontSize: 12 }}>{bits}</Text> : null}
        </Pressable>
      </View>
    );
  };

  return (
    <Screen title="Shopping">
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 28 }} keyboardShouldPersistTaps="handled">
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {data.lists.map(l => <Chip key={l.id} label={`${l.icon} ${l.name}`} on={l.active} onPress={() => selectList(l.id)} />)}
          <Chip label="+ New list" onPress={() => setListForm(null)} />
        </ScrollView>

        <Card style={{ gap: 10 }}>
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
            <TextInput value={text} onChangeText={setText} onSubmitEditing={addTyped} returnKeyType="done" blurOnSubmit={false}
              placeholder="Add an item" placeholderTextColor={t.muted} accessibilityLabel="Add an item" maxLength={80}
              style={{ flex: 1, color: t.text, backgroundColor: t.surface2, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 11, fontSize: 16 }} />
            <Button label="Add" onPress={addTyped} disabled={!typed} style={{ paddingHorizontal: 18 }} />
          </View>
          {offers.length || typed ? (
            <View style={{ gap: 6 }}>
              <Text style={{ color: t.muted, fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.4 }}>{typed ? 'Did you mean' : 'Often bought'}</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {typed && !exact ? <Chip label={`+ “${typed}”`} on onPress={addTyped} /> : null}
                {offers.map(p => <Chip key={p.id} label={p.name} onPress={() => addProduct(p)} />)}
              </View>
            </View>
          ) : null}
        </Card>

        {!view.aisles.length && !view.trolley.length ? (
          <Card style={{ gap: 6 }}>
            <Title>Nothing to buy</Title>
            <Body muted>Type an item above, or tap one of the often-bought ones. This list works without a signal.</Body>
          </Card>
        ) : null}

        {view.aisles.map(a => (
          <Card key={a.category.id} style={{ paddingVertical: 10 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingBottom: 2 }}>
              <MaterialCommunityIcons name={(a.category.icon in MaterialCommunityIcons.glyphMap ? a.category.icon : 'tag') as IconName} size={20} color={a.category.color} />
              <Text style={{ color: t.text, fontWeight: '800', fontSize: 15, flex: 1 }}>{a.category.name}</Text>
              <Text style={{ color: t.muted, fontSize: 12 }}>{a.items.length}</Text>
            </View>
            {a.items.map(i => row(i, false))}
          </Card>
        ))}

        {view.trolley.length ? (
          <Card style={{ paddingVertical: 10 }}>
            <Pressable onPress={() => setShowTrolley(v => !v)} accessibilityRole="button" accessibilityLabel="Show or hide the trolley" style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <MaterialCommunityIcons name="cart-check" size={20} color={t.accent} />
              <Text style={{ color: t.text, fontWeight: '800', fontSize: 15, flex: 1 }}>In the trolley</Text>
              <Text style={{ color: t.muted, fontSize: 12 }}>{view.trolley.length} {showTrolley ? '▾' : '▸'}</Text>
            </Pressable>
            {showTrolley ? view.trolley.map(i => row(i, true)) : null}
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 8 }}>
              <Button kind="quiet" label="Put all back" onPress={untickAll} style={{ flex: 1 }} />
              <Button label="Done shopping" onPress={clearTicked} style={{ flex: 1 }} />
            </View>
          </Card>
        ) : null}

        {totals && (totals.left || totals.trolley) ? (
          <Card style={{ gap: 2 }}>
            <Text style={{ color: t.text, fontSize: 16, fontWeight: '800' }}>
              {totals.left} to buy{totals.trolley ? ` · ${totals.trolley} in the trolley` : ''}
            </Text>
            {totals.count ? (
              <Text style={{ color: t.muted, fontSize: 13 }}>
                About {moneyText(totals.total, catalog.currency)}{totals.unpriced ? ` (${totals.unpriced} without a price)` : ''}
              </Text>
            ) : null}
          </Card>
        ) : null}

        <Button kind="quiet" label={`Change “${list.name}”`} onPress={() => setListForm(list)} />
      </ScrollView>
      <ItemForm item={editing} onClose={() => setEditing(null)} />
      <ListForm list={listForm} onClose={() => setListForm(undefined)} />
    </Screen>
  );
}
