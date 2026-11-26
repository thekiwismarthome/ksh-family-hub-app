import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import type * as React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/theme/theme';

type BottomTabBarProps = Parameters<NonNullable<React.ComponentProps<typeof Tabs>['tabBar']>>[0];
type IconName = keyof typeof MaterialCommunityIcons.glyphMap;
const TABS: { name: string; label: string; icon: IconName }[] = [
  { name: 'index', label: 'Home', icon: 'home-variant' },
  { name: 'chores', label: 'Chores', icon: 'format-list-checks' },
  { name: 'shopping', label: 'Shopping', icon: 'cart' },
  { name: 'meals', label: 'Meals', icon: 'silverware-fork-knife' },
  { name: 'more', label: 'More', icon: 'dots-grid' },
];

/** The menu: neutral icons that light up in the theme's accent only for the page you are on. */
function Bar({ state, navigateToTab }: BottomTabBarProps) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.bar, { backgroundColor: t.nav, borderColor: t.border, marginBottom: 10 + insets.bottom }]}>
      {state.routes.map((route, i) => {
        const tab = TABS.find(x => x.name === route.name);
        if (!tab) return null;
        const on = state.index === i;
        return (
          <Pressable key={route.key} accessibilityRole="tab" accessibilityLabel={tab.label} accessibilityState={{ selected: on }}
            onPress={() => { if (!on) navigateToTab(route.key); }}
            style={styles.item}>
            <View style={[styles.tile, { backgroundColor: on ? t.accent : t.surface2 }]}>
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
  return (
    <Tabs tabBar={props => <Bar {...props} />} screenOptions={{ headerShown: false }}>
      {TABS.map(t => <Tabs.Screen key={t.name} name={t.name} />)}
    </Tabs>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', justifyContent: 'space-around', marginHorizontal: 10, marginTop: 6, paddingTop: 10, paddingBottom: 9, paddingHorizontal: 6, borderRadius: 28, borderWidth: StyleSheet.hairlineWidth },
  item: { flex: 1, alignItems: 'center', gap: 5, paddingHorizontal: 2 },
  tile: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
});
