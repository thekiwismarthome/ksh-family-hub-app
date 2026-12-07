import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter, type Href } from 'expo-router';
import { Pressable, ScrollView, View } from 'react-native';
import { Card, Screen } from '@/components/ui';
import { useTheme } from '@/theme/theme';
import { openTimers } from '@/components/timers';
import { Text } from '@/components/text';

type IconName = keyof typeof MaterialCommunityIcons.glyphMap;
const ITEMS: { label: string; hint: string; icon: IconName; href?: Href; open?: () => void }[] = [
  { label: 'Cooking timers', hint: 'Several at once; they go off even when the app is closed', icon: 'timer-outline', open: openTimers },
  { label: 'Calendar', hint: 'Family events, with chores alongside', icon: 'calendar-month', href: '/calendar' },
  { label: 'Finance', hint: 'Pocket money and spending', icon: 'piggy-bank', href: '/finance' },
  { label: "Kids' screen", hint: 'A big, bright screen for one child', icon: 'rocket-launch', href: '/kids' },
  { label: 'People & guests', hint: 'Who is in the family', icon: 'account-multiple', href: '/people' },
  { label: 'Home Assistant', hint: 'Keep this app in step with your home, near or far', icon: 'home-assistant', href: '/homeassistant' },
  { label: 'Settings', hint: 'Theme, light and dark', icon: 'cog', href: '/settings' },
];

export default function More() {
  const t = useTheme();
  const router = useRouter();
  return (
    <Screen title="More">
      <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
        <Card style={{ paddingVertical: 6 }}>
          {ITEMS.map(i => (
            <Pressable key={i.label} accessibilityRole="button" onPress={() => (i.open ? i.open() : i.href && router.push(i.href))}
              style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12, opacity: pressed ? 0.7 : 1 })}>
              <View style={{ width: 42, height: 42, borderRadius: 14, backgroundColor: t.surface2, alignItems: 'center', justifyContent: 'center' }}>
                <MaterialCommunityIcons name={i.icon} size={24} color={t.muted} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ color: t.text, fontSize: 16, fontWeight: '700' }}>{i.label}</Text>
                <Text style={{ color: t.muted, fontSize: 13 }}>{i.hint}</Text>
              </View>
              <MaterialCommunityIcons name="chevron-right" size={22} color={t.muted} />
            </Pressable>
          ))}
        </Card>
      </ScrollView>
    </Screen>
  );
}
