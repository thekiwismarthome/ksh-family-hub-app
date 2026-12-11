import { useEffect, useState } from 'react';
import { useRouter } from 'expo-router';
import { Linking, Pressable, ScrollView, View } from 'react-native';
import { Body, Button, Card, Chip, Screen, Title, Toggle } from '@/components/ui';
import { UpdateCard } from '@/components/update-card';
import { requestPinWidget } from 'react-native-android-widget';
import { WIDGET_NAME } from '@/widget/task-handler';
import { askPermission, permission, sendTest, type Permission } from '@/data/reminder-scheduler';
import { useApp } from '@/data/app-context';
import { PALETTES } from '@/theme/palettes.generated';
import { useTheme } from '@/theme/theme';
import type { Mode } from '@/core/settings';
import { REGIONS } from '@/core/shopping-logic';
import { Text } from '@/components/text';

const MODES: { id: Mode; label: string }[] = [{ id: 'system', label: 'Like my phone' }, { id: 'light', label: 'Light' }, { id: 'dark', label: 'Dark' }];

export default function Settings() {
  const t = useTheme();
  const router = useRouter();
  const { settings, setTheme, setMode, setRegion, catalog, reminders, setReminders, people, kiosk, setKiosk } = useApp();
  const [allowed, setAllowed] = useState<Permission>('undetermined');
  useEffect(() => { void permission().then(setAllowed).catch(() => undefined); }, [reminders.on]);
  const turnReminders = async (on: boolean) => {
    await setReminders({ ...reminders, on });
    if (on && allowed !== 'granted') setAllowed(await askPermission().catch(() => 'denied' as const));
  };
  const toggleWho = (id: string) => setReminders({ ...reminders, people: reminders.people.includes(id) ? reminders.people.filter(x => x !== id) : [...reminders.people, id] });
  return (
    <Screen title="Settings" back={() => router.back()}>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14 }}>
        <Card style={{ gap: 12 }}>
          <Title>Light or dark</Title>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {MODES.map(m => <Chip key={m.id} label={m.label} on={settings.mode === m.id} onPress={() => setMode(m.id)} />)}
          </View>
        </Card>
        <Card style={{ gap: 4 }}>
          <Title>Theme</Title>
          <Body muted>Each one has a light and a dark look.</Body>
          <View style={{ marginTop: 8 }}>
            {PALETTES.map(p => {
              const on = settings.theme === p.id;
              const swatch = t.dark ? p.dark : p.light;
              return (
                <Pressable key={p.id} accessibilityRole="radio" accessibilityState={{ selected: on }} onPress={() => setTheme(p.id)}
                  style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, opacity: pressed ? 0.7 : 1 })}>
                  <View style={{ flexDirection: 'row' }}>
                    <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: swatch.bg, borderWidth: 1, borderColor: t.border }} />
                    <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: swatch.accent, marginLeft: -10 }} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: t.text, fontSize: 16, fontWeight: on ? '800' : '600' }}>{p.label}</Text>
                    <Text style={{ color: t.muted, fontSize: 12 }}>{p.note}</Text>
                  </View>
                  {on ? <Text style={{ color: t.accent, fontSize: 18, fontWeight: '800' }}>✓</Text> : null}
                </Pressable>
              );
            })}
          </View>
        </Card>
        <Card style={{ gap: 10 }}>
          <Title>Reminders</Title>
          <Toggle label="Remind me with notifications" value={reminders.on} onChange={v => void turnReminders(v)}
            hint="Calendar events with a reminder, and chores with a due time, arrive as notifications, even when the app is closed." />
          {reminders.on && allowed === 'denied' ? (
            <>
              <Body muted>Notifications are blocked for this app, so nothing will arrive until you allow them.</Body>
              <Button label="Open phone settings" kind="quiet" onPress={() => void Linking.openSettings()} />
            </>) : null}
          {reminders.on && allowed === 'undetermined' ? <Button label="Allow notifications" onPress={() => void askPermission().then(setAllowed)} /> : null}
          {reminders.on && people.length > 1 ? (
            <>
              <Body muted>Who is this phone for? Only things for them (and things for everyone) will remind you.</Body>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                <Chip label="Everyone" on={!reminders.people.length} onPress={() => void setReminders({ ...reminders, people: [] })} />
                {people.map(p => <Chip key={p.id} label={p.name} person={p} on={reminders.people.includes(p.id)} onPress={() => void toggleWho(p.id)} />)}
              </View>
            </>) : null}
          {reminders.on && allowed === 'granted' ? <Button label="Send a test reminder" kind="quiet" onPress={() => void sendTest()} /> : null}
        </Card>
        <Card style={{ gap: 10 }}>
          <Title>Home-screen widget</Title>
          <Body muted>See today's events and chores without opening the app.</Body>
          <Button label="Add the widget to my home screen" kind="quiet" onPress={() => void requestPinWidget({ widgetName: WIDGET_NAME }).catch(() => undefined)} />
        </Card>
        <Card style={{ gap: 10 }}>
          <Title>Wall tablet (kiosk mode)</Title>
          <Toggle label="Keep the screen on and hide the phone's bars" value={kiosk} onChange={v => void setKiosk(v)}
            hint="For a tablet on the wall. To stop people leaving the app, also pin it: open the recent apps list, tap the app's icon, then Pin." />
        </Card>
        <Card style={{ gap: 10 }}>
          <Title>Shopping country</Title>
          <Body muted>Picks the products, aisles and prices offered when you add to a shopping list. Now: {catalog.region}.</Body>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Chip label="Like my phone" on={!settings.region} onPress={() => setRegion('')} />
            {REGIONS.map(r => <Chip key={r} label={r} on={settings.region === r} onPress={() => setRegion(r)} />)}
          </View>
        </Card>
        <UpdateCard always />
        <Card style={{ gap: 4 }}>
          <Title>About</Title>
          <Body muted>KSH Family Hub. Your family's data stays on this phone.</Body>
          <Body muted>Shopping pictures: Icons8 (icons8.com).</Body>
        </Card>
      </ScrollView>
    </Screen>
  );
}
