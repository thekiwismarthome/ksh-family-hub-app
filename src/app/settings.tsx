import { useRouter } from 'expo-router';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { Body, Card, Chip, Screen, Title } from '@/components/ui';
import { useApp } from '@/data/app-context';
import { PALETTES } from '@/theme/palettes.generated';
import { useTheme } from '@/theme/theme';
import type { Mode } from '@/core/settings';
import { REGIONS } from '@/core/shopping-logic';
import Constants from 'expo-constants';

const MODES: { id: Mode; label: string }[] = [{ id: 'system', label: 'Like my phone' }, { id: 'light', label: 'Light' }, { id: 'dark', label: 'Dark' }];

export default function Settings() {
  const t = useTheme();
  const router = useRouter();
  const { settings, setTheme, setMode, setRegion, catalog } = useApp();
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
          <Title>Shopping country</Title>
          <Body muted>Picks the products, aisles and prices offered when you add to a shopping list. Now: {catalog.region}.</Body>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Chip label="Like my phone" on={!settings.region} onPress={() => setRegion('')} />
            {REGIONS.map(r => <Chip key={r} label={r} on={settings.region === r} onPress={() => setRegion(r)} />)}
          </View>
        </Card>
        <Card style={{ gap: 4 }}>
          <Title>About</Title>
          <Body muted>KSH Family Hub app {Constants.expoConfig?.version}. Your family's data stays on this phone.</Body>
        </Card>
      </ScrollView>
    </Screen>
  );
}
