// "Search products…" with the barcode button, and what drops down while you type.
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Text, TextInput } from '@/components/text';
import { searchProducts, type Product } from '@/core/shopping-logic';
import { price } from '@/core/shopping-look';
import { useTheme } from '@/theme/theme';
import { useShoppingActions } from './actions';
import { Picture } from './parts';

export function SearchBar({ onScan, onAdded }: { onScan(): void; onAdded(name: string): void }) {
  const t = useTheme();
  const { data, catalog, add } = useShoppingActions();
  const [text, setText] = useState('');
  const typed = text.trim();
  const matches = useMemo(() => (typed ? searchProducts(data, catalog, typed, 6) : []), [data, catalog, typed]);
  const exact = matches.some(p => p.name.toLowerCase() === typed.toLowerCase());

  const addTyped = async () => { if (typed && await add({ name: typed })) { onAdded(typed); setText(''); } };
  const addProduct = async (p: Product) => { if (await add({ name: p.name, productId: p.id })) { onAdded(p.name); setText(''); } };

  return (
    <View style={{ borderRadius: 16, borderWidth: 1, borderColor: t.border, backgroundColor: t.surface, overflow: 'hidden' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 14, paddingRight: 6, minHeight: 56 }}>
        <MaterialCommunityIcons name="magnify" size={22} color={t.muted} />
        <TextInput value={text} onChangeText={setText} onSubmitEditing={addTyped} returnKeyType="done" blurOnSubmit={false} maxLength={80}
          placeholder="Search products…" placeholderTextColor={t.muted} accessibilityLabel="Search products"
          style={{ flex: 1, color: t.text, fontSize: 16, paddingVertical: 12 }} />
        {text ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Clear" onPress={() => setText('')} hitSlop={8} style={{ padding: 6 }}>
            <MaterialCommunityIcons name="close" size={18} color={t.muted} />
          </Pressable>
        ) : null}
        <Pressable accessibilityRole="button" accessibilityLabel="Scan barcode" onPress={onScan} hitSlop={6}
          style={({ pressed }) => ({ width: 46, height: 46, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? t.surface2 : 'transparent' })}>
          <MaterialCommunityIcons name="barcode-scan" size={28} color={t.text} />
        </Pressable>
      </View>
      {typed ? (
        <View style={{ borderTopWidth: 1, borderTopColor: t.border }}>
          {!exact ? (
            <Pressable accessibilityRole="button" accessibilityLabel={`Add ${typed}`} onPress={addTyped} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, backgroundColor: t.surface2 }}>
              <View style={{ width: 40, height: 40, borderRadius: 10, backgroundColor: t.accent, alignItems: 'center', justifyContent: 'center' }}>
                <MaterialCommunityIcons name="plus" size={24} color={t.accentInk} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ color: t.text, fontWeight: '700', fontSize: 15 }}>Add “{typed}”</Text>
                <Text style={{ color: t.muted, fontSize: 12 }}>quick add to list</Text>
              </View>
            </Pressable>
          ) : null}
          {matches.length ? <Text style={{ color: t.muted, fontSize: 11, fontWeight: '800', letterSpacing: 0.8, paddingHorizontal: 12, paddingTop: 10, paddingBottom: 2 }}>MATCHING PRODUCTS</Text> : null}
          {matches.map((p, i) => (
            <Pressable key={p.id} accessibilityRole="button" accessibilityLabel={`Add ${p.name}`} onPress={() => addProduct(p)}
              style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderTopWidth: i ? 1 : 0, borderTopColor: t.border, backgroundColor: pressed ? t.surface2 : 'transparent' })}>
              <View style={{ width: 40, height: 40, borderRadius: 10, backgroundColor: t.surface2, alignItems: 'center', justifyContent: 'center' }}>
                <Picture name={p.name} category={p.category_id} size={30} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ color: t.text, fontWeight: '600', fontSize: 15 }}>{p.name}</Text>
                {p.price ? <Text style={{ color: t.accent, fontSize: 13, fontWeight: '700' }}>{price(p.price, catalog.currency)}</Text> : null}
              </View>
              <MaterialCommunityIcons name="plus" size={22} color={t.muted} />
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}
