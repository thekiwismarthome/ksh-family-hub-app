import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ActivityIndicator, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppProvider, useApp } from '@/data/app-context';
import { CelebrationHost } from '@/components/celebrate';
import { KidsView } from '@/screens/kids';
import { useKidsStyle } from '@/screens/kids/use-kids-style';
import { ThemeProvider, useTheme } from '@/theme/theme';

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

function Shell() {
  const t = useTheme();
  const { kidsLock, people } = useApp();
  const [kidsStyle] = useKidsStyle();
  const locked = kidsLock ? people.find(p => p.id === kidsLock) : null;
  // A device locked to a child's screen shows only that, until a grown-up unlocks it
  if (locked) {
    return (
      <>
        <StatusBar style="light" />
        <KidsView child={locked} style={kidsStyle} locked onExit={() => undefined} />
        <CelebrationHost />
      </>
    );
  }
  return (
    <>
      <StatusBar style={t.dark ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: t.bg }, animation: 'slide_from_right' }}>
        <Stack.Screen name="(tabs)" />
      </Stack>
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
