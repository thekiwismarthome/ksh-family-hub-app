// Shopping, laid out like the hub's page in Home Assistant: Shopping | Lists tabs, grid or list view, the "…" menu,
// the "Left to buy" card, search with a barcode button, aisles, and "Recently used".
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { Text } from '@/components/text';
import { Screen } from '@/components/ui';
import { listTotals, type Item, type ShoppingList } from '@/core/shopping-logic';
import { categoryColour, recentProducts, sections, tileColumns } from '@/core/shopping-look';
import { quantityStep, removesItem } from '@/core/shopping-view';
import { useWide } from '@/theme/layout';
import { useTheme } from '@/theme/theme';
import { useShoppingActions } from './actions';
import { ItemForm, ListForm } from './forms';
import { ListsTab } from './lists';
import { OptionsMenu } from './options';
import { ItemRow, RecentRow, RecentTile, SectionHeader, Summary, Tile } from './parts';
import { useShoppingPrefs } from './prefs';
import { BarcodeAdd } from './scan';
import { SearchBar } from './search';

type IconName = keyof typeof MaterialCommunityIcons.glyphMap;
type Tab = 'shopping' | 'lists';

export function ShoppingScreen() {
  const t = useTheme();
  const wide = useWide();
  const router = useRouter();
  const { list, data, catalog, add, check, update, remove, untickAll, clearTicked, selectList } = useShoppingActions();
  const [prefs, setPrefs] = useShoppingPrefs();
  const [tab, setTab] = useState<Tab>('shopping');
  const [menu, setMenu] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [editing, setEditing] = useState<Item | null>(null);
  const [listForm, setListForm] = useState<ShoppingList | null | undefined>(undefined);
  const [closed, setClosed] = useState<Record<string, boolean>>({});
  const [width, setWidth] = useState(0);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => setNotice(''), 2600);
    return () => clearTimeout(id);
  }, [notice]);

  // "Keep Screen On" only holds while this page is the one being looked at
  useFocusEffect(useCallback(() => {
    if (!prefs.keepAwake) return;
    void activateKeepAwakeAsync('shopping').catch(() => undefined);
    return () => { void deactivateKeepAwake('shopping').catch(() => undefined); };
  }, [prefs.keepAwake]));

  const shown = useMemo(() => (list ? sections(data, catalog, list.id, prefs.view, prefs.sort, t.dark) : []), [data, catalog, list, prefs.view, prefs.sort, t.dark]);
  const recent = useMemo(() => (list && prefs.showRecent ? recentProducts(data, catalog, list.id, 8) : []), [data, catalog, list, prefs.showRecent]);

  if (!list) return <Screen title="Shopping"><View /></Screen>;
  const totals = listTotals(data, list.id);
  const tiles = prefs.view === 'tile';
  const columns = tileColumns(width, prefs.columns);
  const tileWidth = width ? Math.floor((width - 8 * (columns - 1)) / columns) : 0;
  const recentColour = categoryColour('recent', t.dark);

  const actions = (item: Item) => ({
    onCheck: () => { void check(item.id, !item.checked); },
    onEdit: () => setEditing(item),
    onMore: () => { void update(item.id, { quantity: item.quantity + quantityStep(item) }); },
    onLess: () => { void (removesItem(item) ? remove(item.id) : update(item.id, { quantity: item.quantity - quantityStep(item) })); },
  });

  const header = (id: string, name: string, colour: string, count: number) => (
    <SectionHeader name={name} color={colour} count={count} open={!closed[id]} onToggle={() => setClosed(c => ({ ...c, [id]: !c[id] }))} />
  );

  const pill = (id: Tab, label: string) => {
    const on = tab === id;
    return (
      <Pressable accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => setTab(id)}
        style={{ paddingHorizontal: 16, height: 36, justifyContent: 'center', borderRadius: 999, borderWidth: 1, borderColor: on ? t.accent : t.border, backgroundColor: on ? t.accent : 'transparent' }}>
        <Text style={{ color: on ? t.accentInk : t.muted, fontWeight: '800', fontSize: 14 }}>{label}</Text>
      </Pressable>
    );
  };
  const square = (icon: IconName, label: string, onPress: () => void) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
      style={({ pressed }) => ({ width: 40, height: 40, borderRadius: 12, backgroundColor: t.surface2, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.7 : 1 })}>
      <MaterialCommunityIcons name={icon} size={22} color={t.text} />
    </Pressable>
  );

  return (
    <Screen title="Shopping" max={1180}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: wide ? 6 : 12, paddingBottom: 10 }}>
        {pill('shopping', 'Shopping')}
        {pill('lists', 'Lists')}
        <View style={{ flex: 1 }} />
        {tab === 'shopping' ? (
          <>
            {square(tiles ? 'view-agenda-outline' : 'view-grid-outline', tiles ? 'List view' : 'Grid view', () => setPrefs({ view: tiles ? 'list' : 'tile' }))}
            {square('dots-horizontal', 'List options', () => setMenu(true))}
            <View style={{ width: 1, height: 32, backgroundColor: t.border }} />
          </>
        ) : null}
        <Pressable accessibilityRole="button" accessibilityLabel="Settings" onPress={() => router.push('/settings')}
          style={({ pressed }) => ({ width: 40, height: 40, borderRadius: 20, borderWidth: 1, borderColor: t.border, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.7 : 1 })}>
          <MaterialCommunityIcons name="cog-outline" size={22} color={t.muted} />
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={{ paddingHorizontal: wide ? 6 : 16, paddingBottom: 32 }} keyboardShouldPersistTaps="handled">
        <View onLayout={e => setWidth(e.nativeEvent.layout.width)} style={{ gap: 12 }}>
          {tab === 'lists' ? (
            <ListsTab onOpen={id => { void selectList(id); setTab('shopping'); }} onNew={() => setListForm(null)} onChange={setListForm} />
          ) : (
            <>
              <Summary totals={totals} currency={catalog.currency} />
              <SearchBar onScan={() => setScanning(true)} onAdded={name => setNotice(`Added ${name}`)} />
              {notice ? <Text accessibilityLiveRegion="polite" style={{ color: t.muted, textAlign: 'center', fontWeight: '600' }}>{notice}</Text> : null}

              {!shown.length && !recent.length ? (
                <View style={{ alignItems: 'center', paddingVertical: 60, gap: 8 }}>
                  <Text style={{ fontSize: 60, opacity: 0.35 }}>🛒</Text>
                  <Text style={{ color: t.muted, fontSize: 16 }}>Your shopping list is empty</Text>
                  <Text style={{ color: t.muted, fontSize: 13 }}>Search for products to add items</Text>
                </View>
              ) : null}

              <View>
                {shown.map(s => (
                  <View key={s.id}>
                    {s.name ? header(s.id, s.name, s.color, s.items.length) : null}
                    {closed[s.id] ? null : tiles ? (
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingTop: s.name ? 0 : 6 }}>
                        {tileWidth ? s.items.map(i => <Tile key={i.id} item={i} width={tileWidth} color={s.name ? s.color : categoryColour(i.category_id, t.dark)} currency={catalog.currency} showPrice={prefs.showPrice} {...actions(i)} />) : null}
                      </View>
                    ) : (
                      <View style={{ paddingHorizontal: 4 }}>
                        {s.items.map((i, n) => <ItemRow key={i.id} item={i} currency={catalog.currency} showPrice={prefs.showPrice} last={n === s.items.length - 1} {...actions(i)} />)}
                      </View>
                    )}
                  </View>
                ))}

                {recent.length ? (
                  <View>
                    {header('_recent', 'Recently Used', recentColour, recent.length)}
                    {closed._recent ? null : tiles ? (
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                        {tileWidth ? recent.map(p => <RecentTile key={p.id} product={p} width={tileWidth} color={recentColour} currency={catalog.currency} showPrice={prefs.showPrice} onAdd={() => { void add({ name: p.name, productId: p.id }); }} />) : null}
                      </View>
                    ) : (
                      <View style={{ paddingHorizontal: 4 }}>
                        {recent.map((p, n) => <RecentRow key={p.id} product={p} currency={catalog.currency} showPrice={prefs.showPrice} last={n === recent.length - 1} onAdd={() => { void add({ name: p.name, productId: p.id }); }} />)}
                      </View>
                    )}
                  </View>
                ) : null}
              </View>
            </>
          )}
        </View>
      </ScrollView>

      <OptionsMenu visible={menu} prefs={prefs} onChange={setPrefs} onClose={() => setMenu(false)} onClearTicked={() => { void clearTicked(); }} onUntickAll={() => { void untickAll(); }} ticked={totals.trolley} />
      <BarcodeAdd scanning={scanning} onClose={() => setScanning(false)} onNotice={setNotice} />
      <ItemForm item={editing} onClose={() => setEditing(null)} />
      <ListForm list={listForm} onClose={() => setListForm(undefined)} />
    </Screen>
  );
}
