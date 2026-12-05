import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useTheme } from '@/theme/theme';
import { Text } from '@/components/text';

/** Four dots and a number pad. Calls onSubmit with the four digits; the caller says whether they were right. */
export function PinPad({ onSubmit, error, big }: { onSubmit(pin: string): void; error?: string | null; big?: boolean }) {
  const t = useTheme();
  const [pin, setPin] = useState('');
  const size = big ? 78 : 64;
  const press = (d: string) => {
    if (pin.length >= 4) return;
    const next = pin + d;
    setPin(next);
    if (next.length === 4) { onSubmit(next); setTimeout(() => setPin(''), 250); }
  };
  const key = (label: string, onPress: () => void, a11y?: string) => (
    <Pressable key={label} accessibilityRole="button" accessibilityLabel={a11y ?? label} onPress={onPress}
      style={({ pressed }) => ({ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: t.surface2, opacity: pressed ? 0.6 : 1 })}>
      <Text style={{ color: t.text, fontSize: big ? 30 : 26, fontWeight: '700' }}>{label}</Text>
    </Pressable>
  );
  return (
    <View style={{ alignItems: 'center', gap: 18 }}>
      <View accessibilityLabel={`${pin.length} of 4 digits entered`} style={{ flexDirection: 'row', gap: 14, height: 20 }}>
        {[0, 1, 2, 3].map(i => <View key={i} style={{ width: 16, height: 16, borderRadius: 8, borderWidth: 2, borderColor: t.accent, backgroundColor: i < pin.length ? t.accent : 'transparent' }} />)}
      </View>
      <Text accessibilityLiveRegion="polite" style={{ color: '#e5484d', fontWeight: '700', minHeight: 20 }}>{error ?? ''}</Text>
      <View style={{ width: size * 3 + 32, flexDirection: 'row', flexWrap: 'wrap', gap: 16, justifyContent: 'center' }}>
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map(d => key(d, () => press(d)))}
        <View style={{ width: size, height: size }} />
        {key('0', () => press('0'))}
        {key('⌫', () => setPin(p => p.slice(0, -1)), 'Delete')}
      </View>
    </View>
  );
}
