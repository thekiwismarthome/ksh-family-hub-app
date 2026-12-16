// The row of tabs at the top of a hub page: the open tab is a blue label, the others are small icon squares, and Settings
// sits at the right as a gear. The same in Chores and Calendar, as in the hub in Home Assistant.
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Pressable, View } from 'react-native';
import { Text } from '@/components/text';
import { useTheme } from '@/theme/theme';

type Icon = keyof typeof MaterialCommunityIcons.glyphMap;
export type HubTab<T extends string> = { id: T; label: string; icon: Icon };

export function HubTabs<T extends string>({ tabs, value, onChange, settings }: { tabs: HubTab<T>[]; value: T | 'settings'; onChange(v: T | 'settings'): void; settings?: boolean }) {
  const t = useTheme();
  const open = (label: string, id: T | 'settings') => (
    <Pressable key={id} accessibilityRole="tab" accessibilityState={{ selected: true }} accessibilityLabel={label} onPress={() => onChange(id)}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16, height: 40, justifyContent: 'center', borderRadius: 999, backgroundColor: t.accent }}>
      <Text style={{ color: t.accentInk, fontWeight: '800', fontSize: 14 }}>{label}</Text>
    </Pressable>
  );
  const square = (label: string, icon: Icon, id: T | 'settings') => (
    <Pressable key={id} accessibilityRole="tab" accessibilityState={{ selected: false }} accessibilityLabel={label} onPress={() => onChange(id)}
      style={({ pressed }) => ({ width: 40, height: 40, borderRadius: 12, backgroundColor: t.surface2, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.7 : 1 })}>
      <MaterialCommunityIcons name={icon} size={22} color={t.text} />
    </Pressable>
  );
  return (
    <View accessibilityRole="tablist" style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingBottom: 6 }}>
      {tabs.map(x => (value === x.id ? open(x.label, x.id) : square(x.label, x.icon, x.id)))}
      <View style={{ flex: 1 }} />
      {settings ? (value === 'settings' ? open('Settings', 'settings') : square('Settings', 'cog-outline', 'settings')) : null}
    </View>
  );
}
