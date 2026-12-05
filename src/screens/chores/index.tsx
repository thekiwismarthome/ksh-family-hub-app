import { useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Body, Button, Card, Chip, Screen, Segmented, Title } from '@/components/ui';
import { WhoButton, WhoSheet } from '@/components/who-sheet';
import { waitingForAdult } from '@/core/chores-view';
import { displayName } from '@/core/people';
import { useWide } from '@/theme/layout';
import { useApp } from '@/data/app-context';
import { ChoreListTab } from './list';
import { PointsTab } from './points';
import { RoutinesTab } from './routines';
import { TodayTab } from './today';
import { Text } from '@/components/text';

type Tab = 'today' | 'chores' | 'routines' | 'points';

export function ChoresScreen() {
  const { people, person, choresData } = useApp();
  const wide = useWide();
  const router = useRouter();
  const [tab, setTab] = useState<Tab>('today');
  // everyone sees whose chores they are looking at; a child starts on their own
  const [filter, setFilter] = useState<string | null>(person && person.role !== 'adult' ? person.id : null);
  const [who, setWho] = useState(false);
  useEffect(() => { setFilter(person && person.role !== 'adult' ? person.id : null); }, [person?.id, person?.role]);

  const waiting = waitingForAdult(choresData);
  const toApprove = person?.role === 'adult' ? waiting.chores.length + waiting.rewards.length : 0;

  return (
    <Screen title="Chores" right={<WhoButton onPress={() => setWho(true)} />} max={wide ? 840 : undefined}>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 24 }} keyboardShouldPersistTaps="handled">
        {!people.length ? (
          <Card style={{ gap: 10 }}>
            <Title>Add your family first</Title>
            <Body muted>Chores are for people. Add them in People & guests.</Body>
            <Button label="Add people" onPress={() => router.push('/people')} />
          </Card>
        ) : (
          <>
            <Segmented<Tab> value={tab} onChange={setTab} options={[{ id: 'today', label: 'Today', icon: 'calendar-check-outline' }, { id: 'chores', label: 'Chores', icon: 'format-list-checks' }, { id: 'routines', label: 'Routines', icon: 'weather-sunny' }, { id: 'points', label: 'Points', icon: 'star-outline' }]} />
            {toApprove ? (
              <View style={{ alignSelf: 'flex-end', backgroundColor: '#F59A4D', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 4 }}>
                <Text style={{ color: '#1a1006', fontWeight: '800', fontSize: 12.5 }}>{toApprove} to approve</Text>
              </View>
            ) : null}
            {tab !== 'points' ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                <Chip label="Everyone" on={!filter} onPress={() => setFilter(null)} />
                {people.map(p => <Chip key={p.id} label={displayName(p)} person={p} on={filter === p.id} color={p.color} onPress={() => setFilter(p.id)} />)}
              </ScrollView>
            ) : null}
            {tab === 'today' ? <TodayTab filter={filter} /> : tab === 'chores' ? <ChoreListTab filter={filter} /> : tab === 'routines' ? <RoutinesTab filter={filter} /> : <PointsTab />}
            {person?.role === 'adult' && people.some(p => p.role === 'child') ? (
              <View style={{ marginTop: 8 }}><Button kind="quiet" label="Open the kids' screen" onPress={() => router.push('/kids')} /></View>
            ) : null}
          </>
        )}
      </ScrollView>
      <WhoSheet visible={who} onClose={() => setWho(false)} />
    </Screen>
  );
}
