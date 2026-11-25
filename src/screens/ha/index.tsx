import { useEffect, useState } from 'react';
import { Alert, ScrollView, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Body, Button, Card, Field, Label, Screen, Segmented, Title } from '@/components/ui';
import { addressWarning, ago } from '@/core/sync-address';
import type { Address, FirstSync } from '@/core/sync-service';
import { useApp } from '@/data/app-context';
import { useTheme } from '@/theme/theme';

const SLOTS = [
  { name: 'Home', label: 'At home', hint: 'http://homeassistant.local:8123' },
  { name: 'Away', label: 'Away from home (Nabu Casa or your own https address)', hint: 'https://xxxxxxxx.ui.nabu.casa' },
  { name: 'VPN', label: 'Over a VPN (optional)', hint: 'http://100.x.x.x:8123' },
];

const FIRST: { id: FirstSync; label: string; what: string }[] = [
  { id: 'merge', label: 'Combine', what: 'Keep what is on this phone and what is in Home Assistant. If both have the same family member, you may end up with two to tidy up.' },
  { id: 'ha', label: "Use Home Assistant's", what: "Replace what is on this phone with what Home Assistant has. Best for a new phone." },
  { id: 'phone', label: "Use this phone's", what: "Replace what Home Assistant has with what is on this phone. Best if Home Assistant is new and empty." },
];

export function HomeAssistantScreen() {
  const t = useTheme();
  const router = useRouter();
  const { sync, syncStatus, person, people } = useApp();
  const cfg = sync.config;
  const [slots, setSlots] = useState<string[]>(['', '', '']);
  const [token, setToken] = useState('');
  const [first, setFirst] = useState<FirstSync>('merge');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    setSlots(SLOTS.map(s => cfg.addresses.find(a => a.name === s.name)?.url ?? ''));
    setFirst(cfg.firstSync);
  }, [cfg.addresses, cfg.firstSync]);

  // a new phone has nobody yet: connecting is how it gets the family, so it is allowed until there are people to ask
  const isAdult = !people.length || person?.role === 'adult';
  const addresses = (): Address[] => SLOTS.map((s, i) => ({ name: s.name, url: slots[i].trim() })).filter(a => a.url);
  const connected = cfg.enabled && sync.hasToken;

  const test = async () => {
    setBusy(true); setResult(null);
    try {
      const r = await sync.test(addresses(), token.trim());
      setResult({ ok: true, text: `Connected through ${r.via}. Home Assistant has: ${r.docs.join(', ')}.` });
    } catch (e) { setResult({ ok: false, text: e instanceof Error ? e.message : 'Could not connect' }); }
    finally { setBusy(false); }
  };

  const connect = async () => {
    const list = addresses();
    if (!list.length) return setResult({ ok: false, text: 'Add at least one address.' });
    if (!token.trim()) return setResult({ ok: false, text: 'Paste your access token.' });
    setBusy(true); setResult(null);
    try {
      await sync.test(list, token.trim());
      await sync.enable(list, token.trim(), first);
      setToken('');
      await sync.syncNow();
      setResult({ ok: sync.status.phase === 'idle', text: sync.status.phase === 'idle' ? 'Connected. Your family data is now kept in step.' : sync.status.message ?? 'Connected, but the first sync did not finish.' });
    } catch (e) { setResult({ ok: false, text: e instanceof Error ? e.message : 'Could not connect' }); }
    finally { setBusy(false); }
  };

  const saveAddresses = async () => {
    await sync.updateAddresses(addresses());
    setEditing(false);
    void sync.syncNow();
  };

  const stop = () => Alert.alert('Stop syncing?', 'This phone keeps all its data. It just stops talking to Home Assistant.', [
    { text: 'Keep syncing', style: 'cancel' }, { text: 'Stop', onPress: () => { void sync.disable(false); } },
  ]);
  const forget = () => Alert.alert('Disconnect and forget?', 'The phone keeps its data but forgets the access token and what it agreed with Home Assistant. Connecting again starts with the first sync.', [
    { text: 'Cancel', style: 'cancel' }, { text: 'Disconnect', style: 'destructive', onPress: () => { void sync.disable(true); } },
  ]);

  const phaseText = !cfg.enabled ? 'Not connected' : syncStatus.phase === 'syncing' ? 'Syncing…' : syncStatus.phase === 'idle' ? 'Up to date' : syncStatus.phase === 'offline' ? 'Offline' : syncStatus.phase === 'error' ? 'Needs attention' : 'Waiting';
  const colour = syncStatus.phase === 'idle' ? '#2FBF71' : syncStatus.phase === 'offline' ? '#F5A524' : syncStatus.phase === 'error' ? '#F0555B' : t.muted;

  const addressFields = (
    <View style={{ gap: 12 }}>
      {SLOTS.map((s, i) => {
        const warn = addressWarning(slots[i]);
        return (
          <View key={s.name} style={{ gap: 4 }}>
            <Field label={s.label} value={slots[i]} onChangeText={v => setSlots(x => x.map((y, j) => (j === i ? v : y)))} placeholder={s.hint} autoCapitalize="none" autoCorrect={false} keyboardType="url" />
            {warn ? <Text style={{ color: '#F5A524', fontSize: 12 }}>{warn}</Text> : null}
          </View>
        );
      })}
      <Body muted>The app tries these in order and uses the first that answers, so it works at home, away from home or over a VPN with no switching.</Body>
    </View>
  );

  return (
    <Screen title="Home Assistant" back={() => router.back()}>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 40 }} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
        <Card style={{ gap: 8 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: colour }} />
            <Title>{phaseText}</Title>
          </View>
          {cfg.enabled ? (
            <>
              {syncStatus.via ? <Body muted>Connected through {syncStatus.via}</Body> : null}
              <Body muted>Last synced {ago(syncStatus.lastSync ?? cfg.lastSync)}</Body>
              {syncStatus.message ? <Text style={{ color: syncStatus.phase === 'error' ? '#F0555B' : t.muted, fontSize: 13 }}>{syncStatus.message}</Text> : null}
              <Button label={syncStatus.phase === 'syncing' ? 'Syncing…' : 'Sync now'} onPress={() => { void sync.syncNow(); }} disabled={syncStatus.phase === 'syncing'} />
            </>
          ) : (
            <Body muted>The app works fully on its own. Connect it to Home Assistant to keep the family's lists, chores, calendar, meals and money in step with your other devices, at home or away.</Body>
          )}
        </Card>

        {!isAdult ? (
          <Card><Body muted>Only a grown-up can change how the app connects to Home Assistant.</Body></Card>
        ) : !connected ? (
          <>
            <Card style={{ gap: 12 }}>
              <Title>Connect</Title>
              {addressFields}
              <View style={{ gap: 6 }}>
                <Field label="Access token" value={token} onChangeText={setToken} placeholder="Paste it here" secureTextEntry autoCapitalize="none" autoCorrect={false} />
                <Body muted>In Home Assistant: your profile (bottom left) → Security → Long-lived access tokens → Create token. It must be made by an administrator. The token is kept in this phone's protected storage.</Body>
              </View>
            </Card>
            <Card style={{ gap: 10 }}>
              <Title>The first time</Title>
              <Body muted>What should happen if both this phone and Home Assistant already have family data?</Body>
              <Segmented<FirstSync> value={first} onChange={setFirst} options={FIRST.map(f => ({ id: f.id, label: f.label }))} />
              <Body muted>{FIRST.find(f => f.id === first)!.what}</Body>
            </Card>
            {result ? <Text style={{ color: result.ok ? '#2FBF71' : '#F0555B', fontWeight: '700' }}>{result.text}</Text> : null}
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Button kind="quiet" label="Test" onPress={test} disabled={busy || !token.trim()} style={{ flex: 1 }} />
              <Button label={busy ? 'Connecting…' : 'Connect'} onPress={connect} disabled={busy} style={{ flex: 1 }} />
            </View>
          </>
        ) : (
          <>
            <Card style={{ gap: 10 }}>
              <Title>Addresses</Title>
              {editing ? (
                <>
                  {addressFields}
                  <View style={{ flexDirection: 'row', gap: 10 }}>
                    <Button kind="quiet" label="Cancel" onPress={() => setEditing(false)} style={{ flex: 1 }} />
                    <Button label="Save" onPress={saveAddresses} style={{ flex: 1 }} />
                  </View>
                </>
              ) : (
                <>
                  {cfg.addresses.map(a => <View key={a.url}><Label>{a.name}</Label><Text style={{ color: t.text }}>{a.url}</Text></View>)}
                  <Button kind="quiet" label="Change addresses" onPress={() => setEditing(true)} />
                </>
              )}
            </Card>
            <Card style={{ gap: 4 }}>
              <Title>What is kept in step</Title>
              <Body muted>People, chores and points, the calendar, shopping lists, recipes and the meal plan, and pocket money. Changes made here are sent within a few seconds; changes made in Home Assistant arrive straight away while the app is open. If you change the same thing in both places, Home Assistant's version is kept.</Body>
              <Body muted>Not shared: which shopping list is open, products you added yourself, and private lists in Home Assistant.</Body>
            </Card>
            <Button kind="quiet" label="Pause syncing" onPress={stop} />
            <Button kind="danger" label="Disconnect and forget the token" onPress={forget} />
          </>
        )}
      </ScrollView>
    </Screen>
  );
}
