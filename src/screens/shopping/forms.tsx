import { useEffect, useState } from 'react';
import { Alert, View } from 'react-native';
import { Button, Chip, Field, Label, Sheet } from '@/components/ui';
import { EmojiPicker } from '@/components/emoji-picker';
import { UNITS, type Item, type ShoppingList } from '@/core/shopping-logic';
import { useShoppingActions } from './actions';

const LIST_ICONS = ['🛒', '🥦', '🍞', '🔨', '🎉', '🐶', '🏠', '💊', '🧸', '🍕', '🥩', '🧴'];

const confirm = (title: string, message: string, onYes: () => void) =>
  Alert.alert(title, message, [{ text: 'Keep', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: onYes }]);

/** Make a list (list is null) or change one. `undefined` keeps the sheet closed. */
export function ListForm({ list, onClose }: { list: ShoppingList | null | undefined; onClose(): void }) {
  const { createList, renameList, deleteList, data } = useShoppingActions();
  const [name, setName] = useState('');
  const [icon, setIcon] = useState('🛒');
  useEffect(() => { if (list !== undefined) { setName(list?.name ?? ''); setIcon(list?.icon ?? '🛒'); } }, [list]);
  if (list === undefined) return null;

  const save = async () => {
    const done = list ? await renameList(list.id, name, icon) : await createList(name, icon);
    if (done) onClose();
  };
  return (
    <Sheet visible onClose={onClose} title={list ? 'Change list' : 'New list'}>
      <Field label="Name" value={name} onChangeText={setName} placeholder="Weekly shop, Hardware, Party…" maxLength={60} autoFocus={!list} />
      <EmojiPicker label="Picture" value={icon} onChange={setIcon} quick={LIST_ICONS} />
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Button kind="quiet" label="Cancel" onPress={onClose} style={{ flex: 1 }} />
        <Button label="Save" onPress={save} style={{ flex: 1 }} />
      </View>
      {list && data.lists.length > 1 ? (
        <Button kind="danger" label="Delete this list" onPress={() => confirm('Delete this list?', `"${list.name}" and everything on it will be removed.`, async () => { if (await deleteList(list.id)) onClose(); })} />
      ) : null}
    </Sheet>
  );
}

/** Change one item: how much, a note, the price and which aisle it is in. `null` keeps the sheet closed. */
export function ItemForm({ item, onClose }: { item: Item | null; onClose(): void }) {
  const { update, remove, catalog } = useShoppingActions();
  const [f, setF] = useState({ name: '', quantity: '1', unit: 'ea', note: '', price: '', category: 'other' });
  const set = (patch: Partial<typeof f>) => setF(x => ({ ...x, ...patch }));
  useEffect(() => {
    if (item) setF({ name: item.name, quantity: String(item.quantity), unit: item.unit, note: item.note ?? '', price: item.price === null ? '' : String(item.price), category: item.category_id });
  }, [item]);
  if (!item) return null;

  const save = async () => {
    const done = await update(item.id, { name: f.name, quantity: f.quantity, unit: f.unit, note: f.note, price: f.price, categoryId: f.category });
    if (done) onClose();
  };
  const units = UNITS.includes(f.unit as (typeof UNITS)[number]) ? UNITS : [...UNITS, f.unit];
  return (
    <Sheet visible onClose={onClose} title="Change item">
      <Field label="What" value={f.name} onChangeText={name => set({ name })} maxLength={80} />
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <View style={{ flex: 1 }}><Field label="How many" value={f.quantity} onChangeText={quantity => set({ quantity })} keyboardType="decimal-pad" /></View>
        <View style={{ flex: 1 }}><Field label={`Price per ${f.unit === 'ea' ? 'item' : f.unit}${catalog.currency ? ` (${catalog.currency})` : ''}`} value={f.price} onChangeText={price => set({ price })} keyboardType="decimal-pad" placeholder="Optional" /></View>
      </View>
      <View style={{ gap: 8 }}>
        <Label>Unit</Label>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {units.map(u => <Chip key={u} label={u} on={f.unit === u} onPress={() => set({ unit: u })} />)}
        </View>
      </View>
      <Field label="Note" value={f.note} onChangeText={note => set({ note })} placeholder="Brand, size, where to find it…" maxLength={200} />
      <View style={{ gap: 8 }}>
        <Label>Aisle</Label>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {catalog.categories.map(c => <Chip key={c.id} label={c.name} on={f.category === c.id} color={c.color} onPress={() => set({ category: c.id })} />)}
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Button kind="quiet" label="Cancel" onPress={onClose} style={{ flex: 1 }} />
        <Button label="Save" onPress={save} style={{ flex: 1 }} />
      </View>
      <Button kind="danger" label="Remove from the list" onPress={() => confirm('Remove this item?', item.name, async () => { await remove(item.id); onClose(); })} />
    </Sheet>
  );
}
