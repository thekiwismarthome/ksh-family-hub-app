// Chores, laid out like the hub's page in Home Assistant: Today, Chores, Routines and Points tabs with Settings beside
// them, then who is using the app, then the page itself.
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Avatar, Body, Button, Card, Screen, Title } from '@/components/ui';
import { WhoSheet } from '@/components/who-sheet';
import { Text } from '@/components/text';
import { waitingForAdult } from '@/core/chores-view';
import { displayName } from '@/core/people';
import { useApp } from '@/data/app-context';
import { useTheme } from '@/theme/theme';
import { useWide } from '@/theme/layout';
import { Square, type IconName } from '@/screens/meals/parts';
import { ORANGE } from './hub-bits';
import { ChoreListTab } from './list';
import { PointsTab } from './points';
import { RoutinesTab } from './routines';
import { SettingsTab } from './settings';
import { TodayTab } from './today';

type Tab = 'today' | 'chores' | 'routines' | 'points' | 'settings';
const TABS: { id: Tab; label: string; icon: IconName }[] = [
  { id: 'today', label: 'Today', icon: 'calendar-check-outline' },
  { id: 'chores', label: 'Chores', icon: 'format-list-checks' },
  { id: 'routines', label: 'Routines', icon: 'weather-sunny' },
  { id: 'points', label: 'Points', icon: 'star-outline' },
];

export function ChoresScreen() {
  const t = useTheme();
  const { people, person, choresData } = useApp();
  const canSwitch = people.length > 1;
  const wide = useWide();
  const router = useRouter();
  const [tab, setTab] = useState<Tab>('today');
  // an adult can look at anyone's chores; a child sees their own
  const [filter, setFilter] = useState<string | null>(person && person.role !== 'adult' ? person.id : null);
  const [who, setWho] = useState(false);
  useEffect(() => { setFilter(person && person.role !== 'adult' ? person.id : null); }, [person?.id, person?.role]);

  const waiting = waitingForAdult(choresData);
  const toApprove = person?.role === 'adult' ? waiting.chores.length + waiting.rewards.length : 0;
  const pill = (x: { id: Tab; label: string; icon: IconName }) => (
    <Pressable key={x.id} accessibilityRole="tab" accessibilityState={{ selected: true }} onPress={() => setTab(x.id)}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16, height: 40, justifyContent: 'center', borderRadius: 999, backgroundColor: t.accent }}>
      <Text style={{ color: t.accentInk, fontWeight: '800', fontSize: 14 }}>{x.label}</Text>
    </Pressable>
  );

  return (
    <Screen title="Chores" max={wide ? 840 : undefined}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingBottom: 6 }}>
        {TABS.map(x => tab === x.id ? pill(x) : <Square key={x.id} icon={x.icon} label={x.label} onPress={() => setTab(x.id)} />)}
        <View style={{ flex: 1 }} />
        {tab === 'settings'
          ? <Pressable accessibilityRole="tab" accessibilityState={{ selected: true }} onPress={() => setTab('settings')}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16, height: 40, justifyContent: 'center', borderRadius: 999, backgroundColor: t.accent }}>
              <Text style={{ color: t.accentInk, fontWeight: '800', fontSize: 14 }}>Settings</Text>
            </Pressable>
          : <Square icon="cog-outline" label="Settings" onPress={() => setTab('settings')} />}
      </View>
      <ScrollView key={tab} contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 24 }} keyboardShouldPersistTaps="handled">
        {!people.length ? (
          <Card style={{ gap: 10 }}>
            <Title>Add your family first</Title>
            <Body muted>Chores are for people. Add them in People & guests.</Body>
            <Button label="Add people" onPress={() => router.push('/people')} />
          </Card>
        ) : (
          <>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 6, marginBottom: 4 }}>
              {person ? (
                <Pressable accessibilityRole="button" accessibilityLabel={`Using the app as ${displayName(person)}${canSwitch ? '. Tap to change.' : ''}`} disabled={!canSwitch} onPress={() => setWho(true)}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: t.surface, borderWidth: 1, borderColor: t.border, borderRadius: 999, paddingVertical: 5, paddingLeft: 6, paddingRight: 16 }}>
                  <Avatar person={person} size={38} />
                  <View>
                    <Text style={{ color: t.text, fontWeight: '800', fontSize: 15 }}>{displayName(person)}</Text>
                    <Text style={{ color: t.muted, fontSize: 12.5 }}>{{ adult: 'Adult', child: 'Child', guest: 'Guest' }[person.role]}{canSwitch ? ' · tap to switch' : ''}</Text>
                  </View>
                </Pressable>
              ) : null}
              {toApprove ? (
                <View style={{ marginLeft: 'auto', backgroundColor: ORANGE, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 4 }}>
                  <Text style={{ color: '#2a1503', fontWeight: '800', fontSize: 12.5 }}>{toApprove} to approve</Text>
                </View>
              ) : null}
            </View>
            {tab === 'today' ? <TodayTab filter={filter} onFilter={setFilter} />
              : tab === 'chores' ? <ChoreListTab />
              : tab === 'routines' ? <RoutinesTab filter={filter} onFilter={setFilter} />
              : tab === 'points' ? <PointsTab />
              : <SettingsTab />}
          </>
        )}
      </ScrollView>
      <WhoSheet visible={who} onClose={() => setWho(false)} />
    </Screen>
  );
}
