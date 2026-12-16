import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import type * as React from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/theme/theme';
import { useWide } from '@/theme/layout';
import { Text } from '@/components/text';

type BottomTabBarProps = Parameters<NonNullable<React.ComponentProps<typeof Tabs>['tabBar']>>[0];
type IconName = keyof typeof MaterialCommunityIcons.glyphMap;
const TABS: { name: string; label: string; icon: IconName }[] = [
  { name: 'index', label: 'Home', icon: 'home-outline' },
  { name: 'shopping', label: 'Shopping', icon: 'cart-outline' },
  { name: 'meals', label: 'Meals', icon: 'silverware-fork-knife' },
  { name: 'chores', label: 'Chores', icon: 'check-circle-outline' },
  { name: 'more', label: 'More', icon: 'dots-grid' },
];
/** Pages reached from More: the menu stays, with More lit, as in the hub. */
const UNDER_MORE = ['calendar', 'finance'];

/** The menu: neutral icons that light up in the theme's accent only for the page you are on. */
function Bar({ state, navigateToTab }: BottomTabBarProps) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const short = height < 500; // a phone on its side: a slimmer menu, with the words beside the icons
  const side = Math.max(10 + Math.max(insets.left, insets.right), (width - 640) / 2);
  return (
    <View style={[styles.bar, short && styles.barShort, { backgroundColor: t.nav, borderColor: t.border, marginHorizontal: side, marginBottom: (short ? 4 : 10) + insets.bottom }]}>
      {state.routes.map((route, i) => {
        const tab = TABS.find(x => x.name === route.name);
        if (!tab) return null;
        const open = state.routes[state.index].name;
        const on = state.index === i || (tab.name === 'more' && UNDER_MORE.includes(open));
        return (
          <Pressable key={route.key} accessibilityRole="tab" accessibilityLabel={tab.label} accessibilityState={{ selected: on }}
            onPress={() => { if (state.index !== i) navigateToTab(route.key); }}
            style={[styles.item, short && styles.itemShort]}>
            <View style={[styles.tile, short && styles.tileShort, { backgroundColor: on ? t.accent : t.surface2 }]}>
              <MaterialCommunityIcons name={tab.icon} size={24} color={on ? t.accentInk : t.muted} />
            </View>
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} maxFontSizeMultiplier={1.15}
              style={{ fontSize: 12, fontWeight: on ? '800' : '600', color: on ? t.text : t.muted }}>{tab.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export default function TabLayout() {
  const wide = useWide(); // on a tablet the side menu takes the bottom menu's place
  return (
    <Tabs tabBar={props => (wide ? null : <Bar {...props} />)} screenOptions={{ headerShown: false }}>
      {[...TABS.map(t => t.name), ...UNDER_MORE].map(name => <Tabs.Screen key={name} name={name} />)}
    </Tabs>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', justifyContent: 'space-around', marginTop: 6, paddingTop: 10, paddingBottom: 9, paddingHorizontal: 6, borderRadius: 28, borderWidth: StyleSheet.hairlineWidth },
  item: { flex: 1, alignItems: 'center', gap: 5, paddingHorizontal: 2 },
  tile: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  barShort: { marginTop: 2, paddingTop: 5, paddingBottom: 5 },
  itemShort: { flexDirection: 'row', justifyContent: 'center', gap: 6 },
  tileShort: { width: 34, height: 34, borderRadius: 11 },
});
