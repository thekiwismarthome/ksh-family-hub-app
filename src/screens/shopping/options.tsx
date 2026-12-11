// The "…" menu: the same choices, in the same order, as the hub's.
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Modal, Pressable, StyleSheet, Switch, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from '@/components/text';
import type { ShoppingPrefs } from '@/core/shopping-look';
import { useTheme } from '@/theme/theme';

export function OptionsMenu({ visible, prefs, onChange, onClose, onClearTicked, onUntickAll, ticked }: {
  visible: boolean; prefs: ShoppingPrefs; onChange(p: Partial<ShoppingPrefs>): void; onClose(): void; onClearTicked(): void; onUntickAll(): void; ticked: number;
}) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  if (!visible) return null;
  const heading = (label: string) => <Text style={{ color: t.muted, fontSize: 11, fontWeight: '800', letterSpacing: 0.8, paddingHorizontal: 6 }}>{label}</Text>;
  const line = <View style={{ height: 1, backgroundColor: t.border, marginVertical: 6 }} />;
  const sort = (id: ShoppingPrefs['sort'], label: string) => (
    <Pressable accessibilityRole="radio" accessibilityState={{ checked: prefs.sort === id }} onPress={() => onChange({ sort: id })}
      style={{ flexDirection: 'row', alignItems: 'center', minHeight: 42, paddingHorizontal: 8, borderRadius: 10, backgroundColor: prefs.sort === id ? t.surface2 : 'transparent' }}>
      <Text style={{ color: t.text, fontSize: 15, flex: 1 }}>{label}</Text>
      {prefs.sort === id ? <MaterialCommunityIcons name="check" size={18} color={t.accent} /> : null}
    </Pressable>
  );
  const toggle = (label: string, value: boolean, set: (v: boolean) => void) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 44, paddingHorizontal: 8 }}>
      <Text style={{ color: t.text, fontSize: 15, flex: 1 }}>{label}</Text>
      <Switch value={value} onValueChange={set} accessibilityLabel={label} trackColor={{ true: t.accent, false: t.surface2 }} thumbColor="#fff" />
    </View>
  );
  const action = (icon: keyof typeof MaterialCommunityIcons.glyphMap, label: string, onPress: () => void, colour: string) => (
    <Pressable accessibilityRole="button" onPress={() => { onClose(); onPress(); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44, paddingHorizontal: 8 }}>
      <MaterialCommunityIcons name={icon} size={20} color={colour} />
      <Text style={{ color: colour, fontSize: 15 }}>{label}</Text>
    </Pressable>
  );
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close menu" />
      <View style={{ position: 'absolute', top: insets.top + 118, right: 12, width: 290, backgroundColor: t.sheet, borderRadius: 18, borderWidth: 1, borderColor: t.border, padding: 10, elevation: 12 }}>
        {prefs.view === 'tile' ? (
          <>
            {heading('TILES PER ROW')}
            <View style={{ flexDirection: 'row', backgroundColor: t.surface2, borderRadius: 12, padding: 3, marginTop: 6 }}>
              {(['auto', 2, 3, 4, 5, 6] as const).map(n => (
                <Pressable key={n} accessibilityRole="radio" accessibilityState={{ checked: prefs.columns === n }} accessibilityLabel={`${n} tiles per row`} onPress={() => onChange({ columns: n })}
                  style={{ flex: n === 'auto' ? 1.4 : 1, alignItems: 'center', paddingVertical: 8, borderRadius: 9, backgroundColor: prefs.columns === n ? t.surface : 'transparent' }}>
                  <Text style={{ color: prefs.columns === n ? t.text : t.muted, fontWeight: '700', fontSize: 13 }}>{n === 'auto' ? 'Auto' : n}</Text>
                </Pressable>
              ))}
            </View>
            {line}
          </>
        ) : null}
        {heading('SORT')}
        {sort('category', 'By Category')}
        {sort('alphabetical', 'A–Z')}
        {line}
        {toggle('Show Price', prefs.showPrice, showPrice => onChange({ showPrice }))}
        {toggle('Recently Used', prefs.showRecent, showRecent => onChange({ showRecent }))}
        {toggle('Keep Screen On', prefs.keepAwake, keepAwake => onChange({ keepAwake }))}
        {ticked ? (
          <>
            {line}
            {action('undo', 'Put all back', onUntickAll, t.text)}
            {action('check-all', 'Clear checked items', onClearTicked, '#E5636B')}
          </>
        ) : null}
      </View>
    </Modal>
  );
}
