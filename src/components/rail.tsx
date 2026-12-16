import { MaterialCommunityIcons } from '@expo/vector-icons';
import { usePathname, useRouter, type Href } from 'expo-router';
import { Image, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/theme/theme';
import { Text } from '@/components/text';

type IconName = keyof typeof MaterialCommunityIcons.glyphMap;
type Item = { label: string; icon: IconName; href: Href; path: string; tab?: boolean };

export const RAIL_ITEMS: Item[] = [
  { label: 'Home', icon: 'home-outline', href: '/', path: '/', tab: true },
  { label: 'Shopping', icon: 'cart-outline', href: '/shopping', path: '/shopping', tab: true },
  { label: 'Meals', icon: 'silverware-fork-knife', href: '/meals', path: '/meals', tab: true },
  { label: 'Chores', icon: 'check-circle-outline', href: '/chores', path: '/chores', tab: true },
  { label: 'Calendar', icon: 'calendar-month-outline', href: '/calendar', path: '/calendar', tab: true },
  { label: 'Finance', icon: 'piggy-bank-outline', href: '/finance', path: '/finance', tab: true },
  { label: "Kids", icon: 'rocket-launch-outline', href: '/kids', path: '/kids' },
  { label: 'People', icon: 'account-multiple-outline', href: '/people', path: '/people' },
  { label: 'Settings', icon: 'cog-outline', href: '/settings', path: '/settings' },
];

/** Goes to a main section from anywhere, without piling pages up behind it. */
export function useGoTo() {
  const router = useRouter();
  return (path: string) => {
    const item = RAIL_ITEMS.find(i => i.path === path);
    if (router.canDismiss()) router.dismissAll();
    if (!item || item.tab) router.navigate((item?.href ?? path) as Href); else router.push(item.href);
  };
}

/** The tablet's side menu: the logo, then one icon per section; only the open one shows its name. */
export function Rail() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const goTo = useGoTo();
  const here = pathname.startsWith('/recipe') ? '/meals' : pathname === '/homeassistant' ? '/settings' : pathname;
  return (
    <View style={[styles.column, { backgroundColor: t.bg, paddingTop: insets.top + 8, paddingBottom: insets.bottom + 10, marginLeft: insets.left }]}>
      <Pressable accessibilityRole="button" accessibilityLabel="KSH Family Hub, go to Home" onPress={() => goTo('/')}>
        <Image source={require('../../assets/images/icon.png')} style={styles.logo} />
      </Pressable>
      <View style={[styles.rail, { backgroundColor: t.nav, borderColor: t.border }]}>
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ alignItems: 'center', gap: 6, paddingVertical: 10 }}>
          {RAIL_ITEMS.map(i => {
            const on = here === i.path;
            return (
              <Pressable key={i.path} accessibilityRole="tab" accessibilityLabel={i.label} accessibilityState={{ selected: on }}
                onPress={() => { if (pathname !== i.path) goTo(i.path); }} style={styles.item}>
                <View style={[styles.tile, { backgroundColor: on ? t.accent : t.surface2 }]}>
                  <MaterialCommunityIcons name={i.icon} size={24} color={on ? t.accentInk : t.muted} />
                </View>
                {on ? <Text numberOfLines={1} maxFontSizeMultiplier={1.1} style={{ fontSize: 12, fontWeight: '800', color: t.text }}>{i.label}</Text> : null}
              </Pressable>
            );
          })}
        </ScrollView>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  column: { width: 96, alignItems: 'center', gap: 10 },
  logo: { width: 58, height: 58, borderRadius: 17 },
  rail: { flex: 1, width: 76, borderRadius: 28, borderWidth: StyleSheet.hairlineWidth },
  item: { width: 76, alignItems: 'center', gap: 3, paddingVertical: 2 },
  tile: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
});
