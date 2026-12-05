import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Body, Button, Card, Chip, Label, Screen, Title } from '@/components/ui';
import { displayName } from '@/core/people';
import { useApp } from '@/data/app-context';
import { useTheme } from '@/theme/theme';
import { KIDS_STYLES, KidsView, type KidsStyle } from './index';
import { useKidsStyle } from './use-kids-style';
import { Text } from '@/components/text';

/** Choose a child and a look, then open the kids' screen, or lock this phone or tablet to it. */
export function KidsSetup() {
  const t = useTheme();
  const router = useRouter();
  const { people, lockKids } = useApp();
  const children = people.filter(p => p.role === 'child');
  const [childId, setChildId] = useState<string | null>(children[0]?.id ?? null);
  const [style, setStyle] = useKidsStyle();
  const [open, setOpen] = useState(false);
  const child = children.find(c => c.id === childId) ?? null;

  if (open && child) return <KidsView child={child} style={style} locked={false} onExit={() => setOpen(false)} />;

  return (
    <Screen title="Kids' screen" back={() => router.back()}>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14 }}>
        <Body muted>A big, bright screen for one child: their chores, routines and points. Good for a bedside tablet.</Body>
        {!children.length ? (
          <Card style={{ gap: 8 }}><Title>No children yet</Title><Body muted>Add a child in People & guests first.</Body>
            <Button label="Add people" onPress={() => router.push('/people')} /></Card>
        ) : (
          <>
            <Card style={{ gap: 12 }}>
              <Label>Whose screen?</Label>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {children.map(c => <Chip key={c.id} label={displayName(c)} person={c} on={childId === c.id} color={c.color} onPress={() => setChildId(c.id)} />)}
              </View>
              <Label>Look</Label>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {(Object.keys(KIDS_STYLES) as KidsStyle[]).map(s => <Chip key={s} label={`${KIDS_STYLES[s].deco[0]} ${KIDS_STYLES[s].label}`} on={style === s} onPress={() => setStyle(s)} />)}
              </View>
            </Card>
            <Button label="Open the kids' screen" disabled={!child} onPress={() => setOpen(true)} />
            <Card style={{ gap: 8 }}>
              <Title>Lock this device</Title>
              <Body muted>The device stays on this child's screen, even after the app is closed. A grown-up's PIN is needed to leave it.</Body>
              {people.some(p => p.role === 'adult' && !p.hasPin) ? <Text style={{ color: t.muted, fontSize: 12 }}>Tip: give the grown-ups a PIN first, so a child cannot unlock it.</Text> : null}
              <Button kind="quiet" label="Lock to this child's screen" disabled={!child} onPress={() => child && lockKids(child.id)} />
            </Card>
          </>
        )}
      </ScrollView>
    </Screen>
  );
}
