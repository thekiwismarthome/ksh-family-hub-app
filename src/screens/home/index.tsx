import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { Body, Button, Card, Screen, Title } from '@/components/ui';
import { UpdateCard } from '@/components/update-card';
import { useGoTo } from '@/components/rail';
import { WhoButton, WhoSheet } from '@/components/who-sheet';
import { agenda, timeText } from '@/core/calendar-view';
import type { Occurrence } from '@/core/calendar-logic';
import { dayLabel, dayView } from '@/core/chores-view';
import { displayName } from '@/core/people';
import { planWeek } from '@/core/recipes-logic';
import { listTotals } from '@/core/shopping-logic';
import { ago } from '@/core/sync-address';
import { useApp } from '@/data/app-context';
import { useTheme } from '@/theme/theme';
import { useWide } from '@/theme/layout';
import { Text } from '@/components/text';

type IconName = keyof typeof MaterialCommunityIcons.glyphMap;

/** What the "Coming up" card needs of an event, wherever it comes from. */
type Coming = Pick<Occurrence, 'emoji' | 'title' | 'occurs' | 'all_day' | 'start_time' | 'end_time'>;

const greeting = (name: string | null): string => {
  const h = new Date().getHours();
  const part = h < 5 ? 'Good evening' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
  return name ? `${part}, ${name.split(' ')[0]}` : part;
};

/** One of the summary cards across the top: an icon and name, what is going on, and a way in. */
function Summary({ icon, name, open, onOpen, children }: { icon: IconName; name: string; open: string; onOpen(): void; children: ReactNode }) {
  const t = useTheme();
  return (
    <Card style={{ flexGrow: 1, flexBasis: 210, minHeight: 176, padding: 18, gap: 6 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={{ width: 34, height: 34, borderRadius: 11, backgroundColor: t.surface2, alignItems: 'center', justifyContent: 'center' }}>
          <MaterialCommunityIcons name={icon} size={20} color={t.muted} />
        </View>
        <Text accessibilityRole="header" style={{ color: t.text, fontSize: 15, fontWeight: '700' }}>{name}</Text>
      </View>
      <View style={{ flex: 1, gap: 4, paddingTop: 6 }}>{children}</View>
      <Pressable accessibilityRole="button" accessibilityLabel={open} onPress={onOpen} hitSlop={8} style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Text style={{ color: t.accent, fontWeight: '700', fontSize: 13.5 }}>{open}</Text>
        <MaterialCommunityIcons name="chevron-right" size={18} color={t.accent} />
      </Pressable>
    </Card>
  );
}

function Big({ n, words }: { n: number; words: string }) {
  const t = useTheme();
  return <Text style={{ color: t.text, fontSize: 34, fontWeight: '800' }}>{n}<Text style={{ color: t.muted, fontSize: 15, fontWeight: '600' }}> {words}</Text></Text>;
}

/** The home page, laid out like the hub's home in Home Assistant: a greeting, a card for each part, then "Your hub". Phones and tablets share it. */
export function HomeScreen() {
  const t = useTheme();
  const router = useRouter();
  const goTo = useGoTo();
  const wide = useWide();
  const { people, person, choresData, shoppingData, calendarData, recipesData, today, sync, syncStatus, household, haEvents } = useApp();
  const [who, setWho] = useState(false);
  const viewer = person ? { id: person.id, role: person.role } : null;
  const meals = planWeek(recipesData, today)[0].meals;
  const coming = agenda(calendarData, today, 7, viewer, haEvents).flatMap(d => d.entries).flatMap((e): Coming[] => (
    e.kind === 'event' ? [e.occ] : e.kind === 'ha' ? [{ ...e.ha, emoji: '🗓️', occurs: e.ha.date }] : [])).slice(0, 3);
  const list = shoppingData.lists.find(l => l.active);
  const toBuy = list ? listTotals(shoppingData, list.id).left : 0;
  const day = dayView(choresData, today, today, person && person.role !== 'adult' ? person.id : null, viewer);
  const date = new Date(`${today}T12:00:00`).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });

  const hub: { label: string; icon: IconName; path: string }[] = [
    { label: 'Shopping', icon: 'cart-outline', path: '/shopping' },
    { label: 'Meals', icon: 'silverware-fork-knife', path: '/meals' },
    { label: 'Chores', icon: 'check-circle-outline', path: '/chores' },
    { label: 'Calendar', icon: 'calendar-month-outline', path: '/calendar' },
    { label: 'Finance', icon: 'piggy-bank-outline', path: '/finance' },
    { label: "Kids' screen", icon: 'rocket-launch-outline', path: '/kids' },
    { label: 'People', icon: 'account-multiple-outline', path: '/people' },
    { label: 'Home Assistant', icon: 'home-assistant', path: '/homeassistant' },
    { label: 'Settings', icon: 'cog-outline', path: '/settings' },
  ];

  return (
    <Screen title={household || 'Family Hub'} right={<WhoButton onPress={() => setWho(true)} />} max={1180}>
      <ScrollView contentContainerStyle={{ width: '100%', maxWidth: 980, alignSelf: 'center', paddingHorizontal: 18, paddingTop: 10, paddingBottom: 28, gap: 18 }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 12 }}>
          <View style={{ flex: 1 }}>
            <Text accessibilityRole="header" style={{ color: t.text, fontSize: 26, fontWeight: '800' }}>{greeting(person ? displayName(person) : null)}</Text>
            <Text style={{ color: t.muted, fontSize: 14, marginTop: 2 }}>{date}</Text>
          </View>
          {sync.config.enabled ? (
            <Text accessibilityRole="text" onPress={() => goTo('/homeassistant')} style={{ color: syncStatus.phase === 'error' ? '#F0555B' : t.muted, fontSize: 12, flexShrink: 1, textAlign: 'right' }}>
              {syncStatus.phase === 'syncing' ? 'Syncing…' : syncStatus.phase === 'idle' ? `Synced · ${ago(syncStatus.lastSync)}`
                : syncStatus.phase === 'error' ? `Home Assistant: ${syncStatus.message ?? 'needs attention'}` : 'Not connected to Home Assistant'}
            </Text>
          ) : null}
        </View>

        {!person || person.role === 'adult' ? <UpdateCard /> : null}

        {!people.length ? (
          <Card style={{ gap: 10 }}>
            <Title>Welcome</Title>
            <Body muted>Start by adding your family. Nobody is added for you, and nothing needs Home Assistant.</Body>
            <Button label="Add the family" onPress={() => goTo('/people')} />
          </Card>
        ) : null}

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14 }}>
          <Summary icon="cart-outline" name="Shopping" open="Open shopping" onOpen={() => goTo('/shopping')}>
            {list ? <><Big n={toBuy} words={toBuy === 1 ? 'item to buy' : 'items to buy'} /><Text style={{ color: t.muted, fontSize: 14 }}>{list.name}</Text></>
              : <Text style={{ color: t.muted }}>Add your shopping list to get started.</Text>}
          </Summary>
          <Summary icon="silverware-fork-knife" name="Today's meals" open="Open meals" onOpen={() => goTo('/meals')}>
            {meals.length ? meals.map(m => (
              <Pressable key={m.entry.id} accessibilityRole="button" accessibilityLabel={`Open ${m.recipe.name}`} onPress={() => router.navigate({ pathname: '/meals', params: { recipe: m.recipe.id } })} style={{ flexDirection: 'row', gap: 10, alignItems: 'baseline' }}>
                <Text style={{ width: 76, color: t.muted, fontSize: 11, fontWeight: '800', textTransform: 'uppercase' }}>{m.entry.meal_type}</Text>
                <Text numberOfLines={1} style={{ flex: 1, color: t.text, fontSize: 14.5, fontWeight: '600' }}>{m.recipe.name}</Text>
              </Pressable>
            )) : <Text style={{ color: t.muted }}>Nothing planned for today.</Text>}
          </Summary>
          <Summary icon="check-circle-outline" name="Chores today" open="Open chores" onOpen={() => goTo('/chores')}>
            <Big n={day.todo.length + day.overdue.length} words="to do" />
            <Text style={{ color: t.muted, fontSize: 14 }}>
              {day.done.length} done{day.waiting.length ? ` · ${day.waiting.length} waiting for approval` : ''}{day.overdue.length ? ` · ${day.overdue.length} overdue` : ''}
            </Text>
          </Summary>
          <Summary icon="calendar-month-outline" name="Coming up" open="Open calendar" onOpen={() => goTo('/calendar')}>
            {coming.length ? coming.map((e, i) => (
              <View key={i}>
                <Text numberOfLines={1} style={{ color: t.text, fontSize: 14.5, fontWeight: '600' }}>{e.emoji} {e.title}</Text>
                <Text style={{ color: t.muted, fontSize: 12 }}>{dayLabel(e.occurs, today)}{e.all_day ? '' : ` · ${timeText(e)}`}</Text>
              </View>
            )) : <Text style={{ color: t.muted }}>Nothing in the next week.</Text>}
          </Summary>
        </View>

        <Text style={{ color: t.muted, fontSize: 13, fontWeight: '800', letterSpacing: 1, textTransform: 'uppercase', marginTop: 8 }}>Your hub</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 20, columnGap: wide ? 6 : 0 }}>
          {hub.map(h => (
            <Pressable key={h.path} accessibilityRole="button" accessibilityLabel={h.label} onPress={() => goTo(h.path)} style={({ pressed }) => ({ width: wide ? 96 : '25%', alignItems: 'center', gap: 8, opacity: pressed ? 0.7 : 1 })}>
              <View style={{ width: 54, height: 54, borderRadius: 17, borderWidth: 1, borderColor: t.border, backgroundColor: t.surface, alignItems: 'center', justifyContent: 'center' }}>
                <MaterialCommunityIcons name={h.icon} size={28} color={t.muted} />
              </View>
              <Text style={{ color: t.text, fontSize: 12.5, fontWeight: '700', textAlign: 'center' }}>{h.label}</Text>
            </Pressable>
          ))}
        </View>
      </ScrollView>
      <WhoSheet visible={who} onClose={() => setWho(false)} />
    </Screen>
  );
}
