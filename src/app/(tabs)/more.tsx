// More: the rest of the hub's sections as a grid of big tiles, as the hub's "More" sheet shows them.
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter, type Href } from 'expo-router';
import { Pressable, ScrollView, View } from 'react-native';
import { Screen } from '@/components/ui';
import { useTheme } from '@/theme/theme';
import { openTimers } from '@/components/timers';
import { Text } from '@/components/text';

type IconName = keyof typeof MaterialCommunityIcons.glyphMap;
const ITEMS: { label: string; icon: IconName; href?: Href; open?: () => void }[] = [
  { label: 'Calendar', icon: 'calendar-month-outline', href: '/calendar' },
  { label: 'Finance', icon: 'piggy-bank-outline', href: '/finance' },
  { label: 'Timers', icon: 'timer-outline', open: openTimers },
  { label: "Kids' screen", icon: 'rocket-launch-outline', href: '/kids' },
  { label: 'People', icon: 'account-multiple-outline', href: '/people' },
  { label: 'Home Assistant', icon: 'home-assistant', href: '/homeassistant' },
  { label: 'Settings', icon: 'cog-outline', href: '/settings' },
];

export default function More() {
  const t = useTheme();
  const router = useRouter();
  return (
    <Screen title="More">
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: 28 }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 26 }}>
          {ITEMS.map(i => (
            <Pressable key={i.label} accessibilityRole="button" accessibilityLabel={i.label} onPress={() => (i.open ? i.open() : i.href && router.push(i.href))}
              style={({ pressed }) => ({ width: '25%', alignItems: 'center', gap: 9, opacity: pressed ? 0.7 : 1 })}>
              <View style={{ width: 54, height: 54, borderRadius: 17, backgroundColor: t.surface2, alignItems: 'center', justifyContent: 'center' }}>
                <MaterialCommunityIcons name={i.icon} size={28} color={t.muted} />
              </View>
              <Text numberOfLines={2} style={{ color: t.text, fontSize: 12.5, fontWeight: '700', textAlign: 'center' }}>{i.label}</Text>
            </Pressable>
          ))}
        </View>
      </ScrollView>
    </Screen>
  );
}
