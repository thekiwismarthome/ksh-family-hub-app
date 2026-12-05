import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Avatar, Body, Button, PersonRow, Sheet } from './ui';
import { PinPad } from './pin-pad';
import { useApp } from '@/data/app-context';
import { canSwitchTo } from '@/core/actor';
import { displayName, type Person } from '@/core/people';
import { useTheme } from '@/theme/theme';
import { Text } from '@/components/text';

/** "Who is using the app?" Choosing someone with a PIN asks for it. */
export function WhoSheet({ visible, onClose }: { visible: boolean; onClose(): void }) {
  const t = useTheme();
  const { people, person, switchTo } = useApp();
  const [asking, setAsking] = useState<Person | null>(null);
  const [error, setError] = useState<string | null>(null);

  const close = () => { setAsking(null); setError(null); onClose(); };
  const choose = async (p: Person, pin?: string) => {
    const res = await switchTo(p.id, pin);
    if (res.ok) close(); else setError(res.error);
  };
  const pick = (p: Person) => {
    setError(null);
    const check = canSwitchTo(person, p);
    if (!check.ok) { setError(check.reason); return; }
    if (check.needsPin) setAsking(p); else choose(p);
  };

  return (
    <Sheet visible={visible} onClose={close} title={asking ? `PIN for ${displayName(asking)}` : 'Who is using the app?'}>
      {asking ? (
        <View style={{ alignItems: 'center', gap: 12 }}>
          <Avatar person={asking} size={64} />
          <PinPad error={error} onSubmit={pin => choose(asking, pin)} />
          <Button kind="quiet" label="Back" onPress={() => { setAsking(null); setError(null); }} />
        </View>
      ) : (
        <View>
          {people.map(p => <PersonRow key={p.id} person={p} onPress={() => pick(p)}
            right={p.id === person?.id ? <Text style={{ color: t.accent, fontWeight: '800', fontSize: 18 }}>✓</Text> : undefined} />)}
          {error ? <Text accessibilityLiveRegion="polite" style={{ color: '#e5484d', fontWeight: '700', marginTop: 8 }}>{error}</Text> : null}
          {!people.length ? <Body muted>Add people first (More → People & guests).</Body> : null}
        </View>
      )}
    </Sheet>
  );
}

/** The person's circle in the top bar: tap it to change who is using the app. */
export function WhoButton({ onPress }: { onPress(): void }) {
  const { person } = useApp();
  if (!person) return null;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Using the app as ${displayName(person)}. Tap to change.`} onPress={onPress} hitSlop={8}>
      <Avatar person={person} size={40} />
    </Pressable>
  );
}
