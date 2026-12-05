import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { useTheme } from '@/theme/theme';
import { Text } from '@/components/text';

// A short burst when something is finished. Each person can choose their own style (or switch it off).
const STYLES: Record<string, string[]> = {
  tape: ['🎉', '🎊', '✨', '🎉', '🎊'],
  fireworks: ['🎆', '🎇', '✨', '🎆', '🎇'],
  balloons: ['🎈', '🎈', '🎈', '🎀', '🎈'],
  stars: ['⭐', '🌟', '✨', '⭐', '🌟'],
};
type Burst = { id: number; style: string; text: string };
let listener: ((b: Burst) => void) | null = null;
let nextId = 1;

/** Show a celebration. `text` is the message under it, e.g. "+2 points". Does nothing for the "off" style. */
export function celebrate(style: string, text: string) {
  if (style === 'off' || !listener) return;
  listener({ id: nextId++, style, text });
}

function Piece({ emoji, index }: { emoji: string; index: number }) {
  const fall = useRef(new Animated.Value(0)).current;
  const x = useRef(8 + ((index * 37) % 80)).current;
  useEffect(() => {
    Animated.timing(fall, { toValue: 1, duration: 1400 + (index % 4) * 200, delay: (index % 6) * 60, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
  }, [fall, index]);
  return (
    <Animated.Text style={{ position: 'absolute', left: `${x}%`, top: 0, fontSize: 30,
      opacity: fall.interpolate({ inputRange: [0, 0.1, 0.8, 1], outputRange: [0, 1, 1, 0] }),
      transform: [{ translateY: fall.interpolate({ inputRange: [0, 1], outputRange: [-20, 520] }) }, { rotate: fall.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${(index % 2 ? 1 : -1) * 240}deg`] }) }] }}>{emoji}</Animated.Text>
  );
}

/** Put this once near the top of the app. */
export function CelebrationHost() {
  const t = useTheme();
  const [burst, setBurst] = useState<Burst | null>(null);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    listener = b => { setBurst(b); clearTimeout(timer); timer = setTimeout(() => setBurst(null), 2200); };
    return () => { listener = null; clearTimeout(timer); };
  }, []);
  if (!burst) return null;
  const emoji = STYLES[burst.style] ?? STYLES.tape;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} accessibilityLiveRegion="polite" accessibilityLabel={burst.text}>
      {Array.from({ length: 18 }, (_, i) => <Piece key={`${burst.id}-${i}`} emoji={emoji[i % emoji.length]} index={i} />)}
      <View style={{ position: 'absolute', top: '36%', left: 0, right: 0, alignItems: 'center' }}>
        <View style={{ backgroundColor: t.sheet, borderRadius: 22, paddingVertical: 14, paddingHorizontal: 24, borderWidth: 1, borderColor: t.border }}>
          <Text style={{ color: t.text, fontSize: 22, fontWeight: '800' }}>{burst.text}</Text>
        </View>
      </View>
    </View>
  );
}
