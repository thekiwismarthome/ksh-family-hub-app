// The Settings tab, as the hub draws it: your PIN, the celebration, seasonal jobs, the kids' screen and the people.
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import { celebrate } from '@/components/celebrate';
import { Avatar, Button, Field, Sheet, Toggle } from '@/components/ui';
import { Text } from '@/components/text';
import * as L from '@/core/chores-logic';
import { displayName, PeopleError } from '@/core/people';
import { useApp } from '@/data/app-context';
import { useTheme } from '@/theme/theme';
import { useActions } from './actions';
import { H3, ListCard, Mini, Muted, PersonChips, Row } from './hub-bits';

const CELEBRATIONS = [
  { id: 'tape', label: 'Ticker tape', icon: '🎊', hint: 'Streamers and confetti fall from the top' },
  { id: 'fireworks', label: 'Fireworks', icon: '🎆', hint: 'Rockets burst across the sky' },
  { id: 'balloons', label: 'Balloons', icon: '🎈', hint: 'Colourful balloons float up' },
  { id: 'stars', label: 'Star shower', icon: '🌟', hint: 'Golden stars twinkle down' },
  { id: 'off', label: 'Off', icon: '🚫', hint: 'No animation' },
] as const;
const ROLE = { adult: 'Adult', child: 'Child', guest: 'Guest' } as const;

export function SettingsTab() {
  const t = useTheme();
  const router = useRouter();
  const { choresData: d, people, person, repo, refreshPeople, today } = useApp();
  const { act } = useActions();
  const isAdult = person?.role === 'adult';
  const [celFor, setCelFor] = useState<string | null>(null);
  const [pinOpen, setPinOpen] = useState(false);
  const [pin, setPin] = useState('');
  const [pin2, setPin2] = useState('');
  const [error, setError] = useState<string | null>(null);
  const who = (isAdult && people.find(p => p.id === celFor)) || person;
  const style = who ? L.celebrationFor(d, who.id) : L.DEFAULT_CELEBRATION;
  const seasonal = L.seasonalState(d);
  const kids = people.filter(p => p.role === 'child');

  const choose = async (id: string) => {
    if (!who) return;
    if (id !== 'off') celebrate(id, 'Nice one!');
    await act(data => L.setCelebration(data, who.id, id));
  };

  const closePin = () => { setPinOpen(false); setPin(''); setPin2(''); setError(null); };
  const savePin = async (remove = false) => {
    if (!person) return;
    if (!remove) {
      if (!/^\d{4}$/.test(pin)) { setError('A PIN is four digits'); return; }
      if (pin !== pin2) { setError('The two PINs are different'); return; }
    }
    try {
      await repo.update(person.id, { pin: remove ? null : pin });
      await refreshPeople();
      closePin();
    } catch (e) { setError(e instanceof PeopleError ? e.message : 'Could not save the PIN'); }
  };
  const removePin = () => Alert.alert('Remove your PIN?', 'Anyone using this device could switch to you.', [
    { text: 'Keep it', style: 'cancel' },
    { text: 'Remove', style: 'destructive', onPress: () => { void savePin(true); } },
  ]);

  return (
    <View>
      {person ? (
        <>
          <H3>Your PIN</H3>
          <ListCard>
            <Row last lead={<Avatar person={person} size={46} />} title={person.hasPin ? 'PIN is on' : 'No PIN yet'}
              sub={person.hasPin ? `Needed to use ${displayName(person)}'s profile on a shared device.` : `Set 4 digits so ${displayName(person)} can sign in on any device.`}
              right={<View style={{ flexDirection: 'row', gap: 8 }}>
                <Mini ok label={person.hasPin ? 'Change' : 'Set PIN'} onPress={() => setPinOpen(true)} />
                {person.hasPin ? <Mini round icon="close" a11y="Remove PIN" onPress={removePin} /> : null}
              </View>} />
          </ListCard>
          <Muted>On a child's own device: tap your name at the top, pick yourself and type your PIN, then tick off your chores and routines. An adult can set or reset a child's PIN under <Text style={{ fontStyle: 'italic' }}>Manage people</Text>.</Muted>
        </>
      ) : null}

      {who ? (
        <>
          <H3>Celebration</H3>
          {isAdult && people.length > 1 ? <PersonChips people={people.filter(p => p.role !== 'guest')} value={who.id} onChange={id => setCelFor(id ?? person?.id ?? null)} hideEveryone /> : null}
          <ListCard style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, padding: 12 }}>
            {CELEBRATIONS.map(c => {
              const on = style === c.id;
              return (
                <Pressable key={c.id} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={`${c.label}. ${c.hint}`} onPress={() => { void choose(c.id); }}
                  style={{ width: '48%', alignItems: 'center', gap: 4, paddingVertical: 14, paddingHorizontal: 8, borderRadius: 16, borderWidth: 2, borderColor: on ? t.accent : t.border, backgroundColor: t.surface2 }}>
                  <Text style={{ fontSize: 34 }}>{c.icon}</Text>
                  <Text style={{ color: t.text, fontSize: 14, fontWeight: '800' }}>{c.label}</Text>
                  <Text style={{ color: t.muted, fontSize: 12, textAlign: 'center' }}>{c.hint}</Text>
                </Pressable>
              );
            })}
          </ListCard>
          <Muted>Plays for {displayName(who)} when they finish a chore or routine. Tap one to choose it and see it.</Muted>
        </>
      ) : null}

      {isAdult ? (
        <>
          <H3>Seasonal jobs</H3>
          <ListCard style={{ padding: 14 }}>
            <Toggle label="Suggest jobs for this time of year" value={seasonal.enabled} onChange={v => { void act(data => L.setSeasonal(data, today, { enabled: v })); }} />
          </ListCard>
          <Muted>Shows <Text style={{ fontStyle: 'italic' }}>In season now</Text> on the Today page, for adults, for everyone in the home to share.</Muted>

          <H3>Kids screen</H3>
          <ListCard>
            {kids.length ? kids.map((p, n) => (
              <Row key={p.id} last={n === kids.length - 1} lead={<Avatar person={p} size={38} />} title={displayName(p)} sub={`For ${displayName(p)}'s bedside screen`}
                right={<Mini label="Open" icon="open-in-new" onPress={() => router.push('/kids')} />} />
            )) : <Muted style={{ marginHorizontal: 16 }}>Add a child under People &amp; guests first.</Muted>}
          </ListCard>
          <Muted>A big, colourful chores, routines and points screen for one child, made for a bedside tablet. Choose a child and a look, then open it or lock the device to it.</Muted>
        </>
      ) : null}

      <H3>People</H3>
      <ListCard>
        {people.map(p => (
          <Row key={p.id} small last={false} lead={<Avatar person={p} size={38} />} title={displayName(p)} sub={`${ROLE[p.role]}${p.hasPin ? ' · PIN' : ''}`} />
        ))}
        {isAdult ? (
          <Row last title="Manage people & guests" sub="Add children and guests, set roles and PINs" lead={<View style={{ width: 42, height: 42, borderRadius: 14, backgroundColor: t.surface2, alignItems: 'center', justifyContent: 'center' }}><MaterialCommunityIcons name="account-multiple-plus-outline" size={24} color={t.text} /></View>}
            right={<MaterialCommunityIcons name="chevron-right" size={22} color={t.muted} />} onPress={() => router.push('/people')} label="Manage people and guests" />
        ) : null}
      </ListCard>

      <H3>How it works</H3>
      <ListCard style={{ paddingHorizontal: 16, paddingVertical: 6 }}>
        {[
          ['Children', 'mark a chore done and an adult approves it. Points are paid once, when it is approved.'],
          ['Adults', 'can do a chore themselves, and it counts straight away.'],
          ['Late', 'means an earlier day that was not finished, or today after the due time. A chore is never late before its starting day.'],
          ['Reminders', "go out at a chore's own due time."],
          ['Routines', 'are step by step, each step on the days you choose, and pay into the same points once the last step of the day is done.'],
        ].map(([b, rest]) => <Text key={b} style={{ color: t.text, fontSize: 14, lineHeight: 20, marginVertical: 8 }}><Text style={{ fontWeight: '800' }}>{b}</Text> {rest}</Text>)}
      </ListCard>

      <Sheet visible={pinOpen} onClose={closePin} title={person?.hasPin ? 'Change your PIN' : 'Set your PIN'}>
        <Field label="New PIN (four digits)" value={pin} onChangeText={v => setPin(v.replace(/\D/g, '').slice(0, 4))} keyboardType="number-pad" secureTextEntry maxLength={4} />
        <Field label="Type it again" value={pin2} onChangeText={v => setPin2(v.replace(/\D/g, '').slice(0, 4))} keyboardType="number-pad" secureTextEntry maxLength={4} />
        {error ? <Text accessibilityLiveRegion="polite" style={{ color: '#e5484d', fontWeight: '700' }}>{error}</Text> : null}
        <Button label="Save PIN" onPress={() => { void savePin(); }} />
      </Sheet>
    </View>
  );
}
