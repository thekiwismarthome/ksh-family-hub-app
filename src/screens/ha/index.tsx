import { useEffect, useState } from 'react';
import { Alert, Platform, ScrollView, View } from 'react-native';
import { useRouter } from 'expo-router';
import { QrScanner } from '@/components/qr-scanner';
import { Body, Button, Card, Field, Label, Screen, Segmented, Title } from '@/components/ui';
import { LoginError, sendCode, signIn, tokenFor, type Step } from '@/core/ha-login';
import { baseUrl } from '@/core/ha-socket';
import { namedAddresses, parsePairing, redeem } from '@/core/pairing';
import { addressWarning, ago } from '@/core/sync-address';
import type { Address, FirstSync } from '@/core/sync-service';
import { useApp } from '@/data/app-context';
import { useTheme } from '@/theme/theme';
import { Text } from '@/components/text';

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

type Way = 'qr' | 'signin' | 'token';

/** What the device is called in Home Assistant's list of access tokens, e.g. "samsung SM-X200". */
function deviceName(): string {
  const c = (Platform.constants ?? {}) as { Brand?: string; Model?: string };
  return [c.Brand, c.Model].filter(Boolean).join(' ').slice(0, 40) || 'Android device';
}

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
  const [way, setWay] = useState<Way>('qr');
  const [signAddress, setSignAddress] = useState('');
  const [user, setUser] = useState('');
  const [password, setPassword] = useState('');
  const [mfa, setMfa] = useState<{ flowId: string; hint: string; address: string } | null>(null);
  const [mfaCode, setMfaCode] = useState('');
  const [scanning, setScanning] = useState(false);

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

  /** Check the token works, keep it, and do the first sync. Shared by all three ways of connecting. */
  const finish = async (list: Address[], accessToken: string) => {
    await sync.test(list, accessToken);
    await sync.enable(list, accessToken, first);
    setToken(''); setPassword(''); setMfa(null); setMfaCode('');
    await sync.syncNow();
    setResult({ ok: sync.status.phase === 'idle', text: sync.status.phase === 'idle' ? 'Connected. Your family data is now kept in step.' : sync.status.message ?? 'Connected, but the first sync did not finish.' });
  };
  const fail = (e: unknown) => setResult({ ok: false, text: e instanceof Error ? e.message : 'Could not connect' });

  const scanned = async (text: string) => {
    const pairing = parsePairing(text);
    if (!pairing) { setResult({ ok: false, text: 'That QR code is not from the KSH Family Hub. Use the one on the hub’s settings page in Home Assistant.' }); setScanning(false); return; }
    setScanning(false); setBusy(true); setResult(null);
    try {
      const { token: got } = await redeem(pairing, deviceName(), fetch);
      await finish(namedAddresses(pairing.addresses), got);
    } catch (e) { fail(e); }
    finally { setBusy(false); }
  };

  const afterStep = async (step: Step, address: string, list: Address[]) => {
    if (step.kind === 'done') {
      const got = await tokenFor(address, step.code, deviceName(), fetch, url => new WebSocket(url) as any);
      await finish(list, got);
    } else if (step.kind === 'mfa') { setMfa({ flowId: step.flowId, hint: step.hint, address }); setResult(null); }
    else setResult({ ok: false, text: step.message });
  };

  const signInNow = async () => {
    const url = baseUrl(signAddress);
    if (!url) return setResult({ ok: false, text: 'Type the address of Home Assistant, such as http://homeassistant.local:8123.' });
    if (!user.trim() || !password) return setResult({ ok: false, text: 'Type your Home Assistant username and password.' });
    setBusy(true); setResult(null);
    try { await afterStep(await signIn(url, user.trim(), password, fetch), url, namedAddresses([url])); }
    catch (e) { fail(e); }
    finally { setBusy(false); }
  };

  const sendMfa = async () => {
    if (!mfa || !mfaCode.trim()) return;
    setBusy(true); setResult(null);
    try { await afterStep(await sendCode(mfa.address, mfa.flowId, mfaCode, fetch), mfa.address, namedAddresses([mfa.address])); }
    catch (e) { fail(e); if (e instanceof LoginError && e.code === 'login_expired') setMfa(null); }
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
              <Segmented<Way> value={way} onChange={w => { setWay(w); setResult(null); setMfa(null); }} options={[
                { id: 'qr', label: 'QR code', icon: 'qrcode-scan' }, { id: 'signin', label: 'Sign in', icon: 'account-key-outline' }, { id: 'token', label: 'Token', icon: 'key-outline' }]} />
              {way === 'qr' ? (
                <>
                  <Body muted>In Home Assistant open KSH Family Hub, go to Settings, and under “Phone and tablet app” press <Text style={{ fontWeight: '800' }}>Show QR code</Text>. Then scan it here. Nothing is typed, and no password is used.</Body>
                  <Button label={busy ? 'Connecting…' : 'Scan the QR code'} onPress={() => { setResult(null); setScanning(true); }} disabled={busy} />
                </>
              ) : way === 'signin' ? (
                <>
                  {mfa ? (
                    <>
                      <Field label={`Code from your ${mfa.hint}`} value={mfaCode} onChangeText={setMfaCode} keyboardType="number-pad" autoCapitalize="none" autoCorrect={false} maxLength={8} onSubmitEditing={sendMfa} />
                      <Button label={busy ? 'Checking…' : 'Send code'} onPress={sendMfa} disabled={busy || !mfaCode.trim()} />
                    </>
                  ) : (
                    <>
                      <Field label="Home Assistant address" value={signAddress} onChangeText={setSignAddress} placeholder="http://homeassistant.local:8123" autoCapitalize="none" autoCorrect={false} keyboardType="url" />
                      {addressWarning(signAddress) ? <Text style={{ color: '#F5A524', fontSize: 12 }}>{addressWarning(signAddress)}</Text> : null}
                      <Field label="Home Assistant username" value={user} onChangeText={setUser} autoCapitalize="none" autoCorrect={false} textContentType="username" autoComplete="username" />
                      <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" autoCorrect={false} textContentType="password" autoComplete="current-password" onSubmitEditing={signInNow} />
                      <Body muted>Your password is sent to Home Assistant once and is not kept. You can add the other addresses (away from home, VPN) once connected. The app then gets an access token of its own, listed in your Home Assistant profile under Security, where you can delete it to disconnect this device. It must be an administrator’s login.</Body>
                      <Button label={busy ? 'Signing in…' : 'Sign in'} onPress={signInNow} disabled={busy} />
                    </>
                  )}
                </>
              ) : (
                <>
                  {addressFields}
                  <View style={{ gap: 6 }}>
                    <Field label="Access token" value={token} onChangeText={setToken} placeholder="Paste it here" secureTextEntry autoCapitalize="none" autoCorrect={false} />
                    <Body muted>In Home Assistant: your profile (bottom left) → Security → Long-lived access tokens → Create token. It must be made by an administrator. The token is kept in this phone's protected storage.</Body>
                  </View>
                </>
              )}
            </Card>
            <Card style={{ gap: 10 }}>
              <Title>The first time</Title>
              <Body muted>What should happen if both this phone and Home Assistant already have family data?</Body>
              <Segmented<FirstSync> value={first} onChange={setFirst} options={FIRST.map(f => ({ id: f.id, label: f.label }))} />
              <Body muted>{FIRST.find(f => f.id === first)!.what}</Body>
            </Card>
            {result ? <Text style={{ color: result.ok ? '#2FBF71' : '#F0555B', fontWeight: '700' }}>{result.text}</Text> : null}
            {way === 'token' ? (
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <Button kind="quiet" label="Test" onPress={test} disabled={busy || !token.trim()} style={{ flex: 1 }} />
                <Button label={busy ? 'Connecting…' : 'Connect'} onPress={connect} disabled={busy} style={{ flex: 1 }} />
              </View>
            ) : null}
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
      <QrScanner visible={scanning} onClose={() => setScanning(false)} onCode={t => { void scanned(t); }} hint="Point the camera at the QR code in the hub" />
    </Screen>
  );
}
