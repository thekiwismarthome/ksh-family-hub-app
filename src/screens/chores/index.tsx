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
import { HubTabs, type HubTab } from '@/components/hub-tabs';
import { ORANGE } from './hub-bits';
import { ChoreListTab } from './list';
import { PointsTab } from './points';
import { RoutinesTab } from './routines';
import { SettingsTab } from './settings';
import { TodayTab } from './today';

type Tab = 'today' | 'chores' | 'routines' | 'points' | 'settings';
const TABS: HubTab<Exclude<Tab, 'settings'>>[] = [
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

  return (
    <Screen title="Chores" max={wide ? 840 : undefined}>
      <HubTabs<Exclude<Tab, 'settings'>> tabs={TABS} value={tab} onChange={setTab} settings />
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
