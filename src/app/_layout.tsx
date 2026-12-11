import { Stack, useRouter, useSegments } from 'expo-router';
import * as Notifications from 'expo-notifications';
import { useKeepAwake } from 'expo-keep-awake';
import * as NavigationBar from 'expo-navigation-bar';
import { useEffect } from 'react';
import { StatusBar } from 'expo-status-bar';
import { useRef } from 'react';
import { ActivityIndicator, AppState, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppProvider, useApp } from '@/data/app-context';
import { CelebrationHost } from '@/components/celebrate';
import { openTimers, TimersHost, usePillBottom } from '@/components/timers';
import { Rail } from '@/components/rail';
import { ShellButtons } from '@/components/shell-buttons';
import { HeaderExtras } from '@/components/ui';
import { useWide } from '@/theme/layout';
import { checkForUpdate, updateIsCurrent } from '@/data/updater';
import { clearUpdateNotices, watchForUpdates } from '@/data/update-notice';
import { KidsView } from '@/screens/kids';
import { useKidsStyle } from '@/screens/kids/use-kids-style';
import { ThemeProvider, useTheme } from '@/theme/theme';
import { Text } from '@/components/text';

// Open on the tabs, whichever other screen happens to sort first
export const unstable_settings = { anchor: '(tabs)' };

function Themed() {
  const { settings } = useApp();
  return (
    <ThemeProvider themeId={settings.theme} mode={settings.mode}>
      <Shell />
    </ThemeProvider>
  );
}

/** A tapped reminder opens the screen it is about (also when the tap is what started the app). */
function NotificationRouter() {
  const router = useRouter();
  const last = Notifications.useLastNotificationResponse();
  const handled = useRef<string | null>(null);
  useEffect(() => {
    if (!last || handled.current === last.notification.request.identifier) return;
    handled.current = last.notification.request.identifier;
    const screen = (last.notification.request.content.data as { screen?: string } | undefined)?.screen;
    if (screen === 'calendar') router.push('/calendar');
    else if (screen === 'chores') router.push('/(tabs)/chores');
    else if (screen === 'update') router.dismissAll();
    else if (screen === 'timers') openTimers();
  }, [last, router]);
  return null;
}

/** Looks for a newer version when the app opens, and now and then when it comes back. */
function UpdateWatch() {
  useEffect(() => {
    void watchForUpdates();
    void checkForUpdate().then(() => { if (updateIsCurrent()) void clearUpdateNotices(); });
    const sub = AppState.addEventListener('change', s => { if (s === 'active') void checkForUpdate(); });
    return () => sub.remove();
  }, []);
  return null;
}

/** Kiosk mode: the screen stays on, and the phone's own bars stay out of the way. */
function KioskMode() {
  useKeepAwake('kiosk');
  useEffect(() => {
    void NavigationBar.setVisibilityAsync('hidden').catch(() => undefined);
    return () => { void NavigationBar.setVisibilityAsync('visible').catch(() => undefined); };
  }, []);
  return null;
}

function Shell() {
  const t = useTheme();
  const { kidsLock, people, kiosk } = useApp();
  const [kidsStyle] = useKidsStyle();
  const wide = useWide();
  // a tablet keeps the side menu beside every page except the kids' screen
  const section = useSegments()[0] as string | undefined;
  const railed = wide && section !== 'kids';
  const locked = kidsLock ? people.find(p => p.id === kidsLock) : null;
  const pillBottom = usePillBottom();
  // A device locked to a child's screen shows only that, until a grown-up unlocks it
  if (locked) {
    return (
      <>
        <StatusBar style="light" hidden={kiosk} />
        <KidsView child={locked} style={kidsStyle} locked onExit={() => undefined} />
        <CelebrationHost />
        {kiosk ? <KioskMode /> : null}
      </>
    );
  }
  return (
    <>
      <StatusBar style={t.dark ? 'light' : 'dark'} hidden={kiosk} />
      {kiosk ? <KioskMode /> : null}
      <NotificationRouter />
      <UpdateWatch />
      <HeaderExtras.Provider value={section !== 'kids' ? <ShellButtons /> : null}>
        <View style={{ flex: 1, flexDirection: 'row', backgroundColor: t.bg }}>
          {railed ? <Rail /> : null}
          <View style={{ flex: 1 }}>
            <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: t.bg }, animation: wide ? 'fade' : 'slide_from_right' }}>
              <Stack.Screen name="(tabs)" />
            </Stack>
          </View>
        </View>
      </HeaderExtras.Provider>
      <TimersHost bottom={pillBottom} />
      <CelebrationHost />
    </>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AppProvider
        loading={<View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#101215' }}><ActivityIndicator color="#659FFF" size="large" /></View>}
        failed={message => (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: '#101215' }}>
            <Text style={{ color: '#E6EBF6', fontSize: 18, fontWeight: '800', marginBottom: 8 }}>The app could not open its data</Text>
            <Text style={{ color: '#8C9098', textAlign: 'center' }}>{message}</Text>
          </View>)}>
        <Themed />
      </AppProvider>
    </SafeAreaProvider>
  );
}
