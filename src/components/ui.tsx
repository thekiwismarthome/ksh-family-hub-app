import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, KeyboardAvoidingView, Modal, PanResponder, Platform, Pressable, ScrollView, StyleSheet, Switch, View, type StyleProp, type TextInputProps, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSegments } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useApp } from '@/data/app-context';
import type { Pictured } from '@/core/pictures';
import { useTheme } from '@/theme/theme';
import { useWide } from '@/theme/layout';
import type { Person } from '@/core/people';
import { displayName } from '@/core/people';
import { Text, TextInput } from '@/components/text';

/** On a wide screen (a tablet, or a phone on its side) pages and panels stay a readable width, in the middle. */
export const column = { width: '100%', maxWidth: 840, alignSelf: 'center' } as const;
export const sheetColumn = { width: '100%', maxWidth: 640, alignSelf: 'center' } as const;

/** The quick add and menu buttons at the right of a page's header. */
export const HeaderExtras = createContext<ReactNode>(null);
/** The pages the side menu leads to: on a tablet they need no back arrow. */
const SECTIONS = ['(tabs)', 'people', 'settings', 'homeassistant'];

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  return <View style={[styles.card, { backgroundColor: t.surface, borderColor: t.border }, style]}>{children}</View>;
}

export function Title({ children }: { children: ReactNode }) {
  const t = useTheme();
  return <Text accessibilityRole="header" style={[styles.title, { color: t.text }]}>{children}</Text>;
}

export function Body({ children, muted, style }: { children: ReactNode; muted?: boolean; style?: object }) {
  const t = useTheme();
  return <Text style={[styles.body, { color: muted ? t.muted : t.text }, style]}>{children}</Text>;
}

/** `fit` keeps the words on one line, shrinking them if need be: for buttons that share a row. */
export function Button({ label, onPress, kind = 'primary', disabled, style, fit }: {
  label: string; onPress(): void; kind?: 'primary' | 'quiet' | 'danger'; disabled?: boolean; style?: StyleProp<ViewStyle>; fit?: boolean;
}) {
  const t = useTheme();
  const bg = kind === 'primary' ? t.accent : 'transparent';
  const fg = kind === 'primary' ? t.accentInk : kind === 'danger' ? '#e5484d' : t.text;
  return (
    <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress}
      style={({ pressed }) => [styles.button, { backgroundColor: bg, borderColor: kind === 'primary' ? 'transparent' : t.border, opacity: disabled ? 0.45 : pressed ? 0.8 : 1 }, style]}>
      <Text style={[styles.buttonText, { color: fg }]} {...(fit ? { numberOfLines: 1, adjustsFontSizeToFit: true, minimumFontScale: 0.7 } : null)}>{label}</Text>
    </Pressable>
  );
}

/** With `person`, their face sits before the label. */
export function Chip({ label, on, onPress, color, person }: { label: string; on?: boolean; onPress(): void; color?: string; person?: Face }) {
  const t = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: !!on }} onPress={onPress}
      style={[styles.chip, { borderColor: on ? (color ?? t.accent) : t.border, backgroundColor: on ? (color ?? t.accent) : 'transparent' },
        person ? { flexDirection: 'row', alignItems: 'center', gap: 7, paddingLeft: 6, paddingVertical: 5 } : null]}>
      {person ? <Avatar person={person} size={26} /> : null}
      <Text style={{ color: on ? t.accentInk : t.muted, fontWeight: '700', fontSize: 14 }}>{label}</Text>
    </Pressable>
  );
}

export function Field({ label, ...props }: TextInputProps & { label: string }) {
  const t = useTheme();
  return (
    <View style={{ gap: 6 }}>
      <Text style={[styles.label, { color: t.muted }]}>{label}</Text>
      <TextInput placeholderTextColor={t.muted} {...props}
        style={[styles.input, { color: t.text, backgroundColor: t.surface, borderColor: t.border }, props.style]} />
    </View>
  );
}

type Face = Pick<Person, 'emoji' | 'color'> & Pictured;

/** The person's circle: their picture, or their emoji on their colour. */
export function Avatar({ person, size = 44 }: { person: Face; size?: number }) {
  const { picture } = useApp();
  const uri = picture(person);
  const [broken, setBroken] = useState<string | null>(null);
  const show = uri && uri !== broken ? uri : null;
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: person.color, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
      {show ? <Image source={{ uri: show }} contentFit="cover" cachePolicy="memory-disk" onError={() => setBroken(show)}
        style={{ width: size - 4, height: size - 4, borderRadius: size / 2 }} />
        : <Text style={{ fontSize: size * 0.52 }}>{person.emoji}</Text>}
    </View>
  );
}

export function PersonRow({ person, right, onPress }: { person: Person; right?: ReactNode; onPress?: () => void }) {
  const t = useTheme();
  return (
    <Pressable onPress={onPress} disabled={!onPress} accessibilityRole={onPress ? 'button' : undefined}
      style={({ pressed }) => [styles.row, { opacity: pressed ? 0.7 : 1 }]}>
      <Avatar person={person} />
      <View style={{ flex: 1 }}>
        <Text style={{ color: t.text, fontWeight: '700', fontSize: 16 }}>{displayName(person)}</Text>
        <Text style={{ color: t.muted, fontSize: 13 }}>{person.role === 'adult' ? 'Adult' : person.role === 'child' ? 'Child' : 'Guest'}{person.hasPin ? ' · PIN' : ''}</Text>
      </View>
      {right}
    </Pressable>
  );
}

/**
 * A page: background, top bar with a title and optional actions, and room for the phone's notch.
 * Pages outside the tab menu also keep clear of the 3-button navigation bar; pages inside it already sit above the menu.
 * On a phone the main pages (the ones with no back arrow) are headed like the hub's: logo, title, quick add, menu.
 * On a tablet the side menu is beside the page, the header runs its full width, and `max` limits how wide the content grows.
 */
export function Screen({ title, children, right, back, max = 840 }: { title: string; children: ReactNode; right?: ReactNode; back?: () => void; max?: number }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const section = useSegments()[0] as string | undefined;
  const wide = useWide();
  const extras = useContext(HeaderExtras);
  const railed = wide && section !== 'kids';
  const inTabs = section === '(tabs)';
  const showBack = back && !(railed && SECTIONS.includes(section ?? ''));
  const hubHeader = !wide && !back;
  return (
    <View style={{ flex: 1, backgroundColor: t.bg, paddingTop: insets.top, paddingBottom: inTabs && !wide ? 0 : insets.bottom, paddingLeft: railed ? 0 : insets.left, paddingRight: insets.right }}>
      <View style={[styles.topbar, railed ? styles.topbarWide : column]}>
        {showBack ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={back} hitSlop={8}
            style={({ pressed }) => ({ width: 48, height: 48, marginLeft: -8, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? t.surface2 : 'transparent' })}>
            <MaterialCommunityIcons name="chevron-left" size={34} color={t.text} />
          </Pressable>
        ) : null}
        {hubHeader ? <Image source={require('../../assets/images/icon.png')} style={styles.logo} accessibilityIgnoresInvertColors /> : null}
        <Text accessibilityRole="header" style={[styles.pageTitle, railed && styles.pageTitleWide, { color: t.text }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{title}</Text>
        {right}
        {railed || hubHeader ? extras : null}
      </View>
      <View style={[column, { flex: 1 }, railed && { maxWidth: max }]}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 22, borderWidth: StyleSheet.hairlineWidth, padding: 16 },
  title: { fontSize: 20, fontWeight: '800' },
  body: { fontSize: 15, lineHeight: 21 },
  button: { borderRadius: 999, borderWidth: 1, paddingVertical: 12, paddingHorizontal: 22, alignItems: 'center', justifyContent: 'center' },
  buttonText: { fontSize: 15, fontWeight: '800' },
  chip: { borderRadius: 999, borderWidth: 1, paddingVertical: 8, paddingHorizontal: 14 },
  label: { fontSize: 12, fontWeight: '700', letterSpacing: 0.4, textTransform: 'uppercase' },
  input: { borderRadius: 14, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 11, fontSize: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
  topbar: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 12, minHeight: 60 },
  pageTitle: { flex: 1, fontSize: 22, fontWeight: '800', letterSpacing: -0.2 },
  topbarWide: { paddingLeft: 6, paddingRight: 16, paddingVertical: 10, minHeight: 70 },
  pageTitleWide: { fontSize: 20 },
  logo: { width: 44, height: 44, borderRadius: 13 },
});

// ---- more shared pieces ------------------------------------------------------------------------------------------------

/**
 * A panel that slides up over the page. It closes with the × at its top, by pulling its top edge down, by tapping the
 * dimmed page above it, or with the phone's back button.
 */
export function Sheet({ visible, onClose, children, title, full, onBack }: { visible: boolean; onClose(): void; children: ReactNode; title?: string; full?: boolean; onBack?: () => void }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const [drag] = useState(() => new Animated.Value(0));
  const closer = useRef(onClose);
  useEffect(() => { closer.current = onClose; }, [onClose]);
  const pull = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dy) > 4,
    onPanResponderMove: (_e, g) => drag.setValue(Math.max(0, g.dy)),
    onPanResponderRelease: (_e, g) => {
      if (g.dy > 70 || g.vy > 0.9) { drag.setValue(0); closer.current(); } else Animated.spring(drag, { toValue: 0, useNativeDriver: true }).start();
    },
    onPanResponderTerminate: () => Animated.spring(drag, { toValue: 0, useNativeDriver: true }).start(),
  }), [drag, closer]);
  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.5)' }}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close" />
        <Animated.View style={[sheetColumn, { backgroundColor: t.sheet, borderTopLeftRadius: 28, borderTopRightRadius: 28, maxHeight: full ? '94%' : '90%', paddingBottom: insets.bottom + 8, transform: [{ translateY: drag }] }]}>
          <View {...pull.panHandlers} style={{ paddingHorizontal: 20, paddingTop: 8, paddingBottom: 4 }}>
            <View accessible={false} style={{ alignSelf: 'center', width: 44, height: 5, borderRadius: 3, backgroundColor: t.border, marginBottom: 6 }} />
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44 }}>
              {onBack ? (
                <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={onBack} hitSlop={8}
                  style={({ pressed }) => ({ width: 38, height: 38, borderRadius: 19, borderWidth: 1, borderColor: t.border, backgroundColor: t.surface, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.7 : 1 })}>
                  <MaterialCommunityIcons name="arrow-left" size={20} color={t.muted} />
                </Pressable>
              ) : null}
              <View style={{ flex: 1 }}>{title ? <Title>{title}</Title> : null}</View>
              <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} hitSlop={8}
                style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, backgroundColor: t.surface2, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.7 : 1 })}>
                <MaterialCommunityIcons name="close" size={22} color={t.text} />
              </Pressable>
            </View>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 8, paddingBottom: 20, gap: 16 }}>
            {children}
          </ScrollView>
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/** A row of tabs, one chosen. On a tablet: separate pills with icons, as in the hub. */
export function Segmented<T extends string>({ options, value, onChange }: { options: { id: T; label: string; icon?: keyof typeof MaterialCommunityIcons.glyphMap }[]; value: T; onChange(v: T): void }) {
  const t = useTheme();
  const wide = useWide();
  return (
    <View accessibilityRole="tablist" style={wide ? { flexDirection: 'row', flexWrap: 'wrap', gap: 8 } : { flexDirection: 'row', backgroundColor: t.surface2, borderRadius: 999, padding: 4, gap: 4 }}>
      {options.map(o => {
        const on = o.id === value;
        const ink = on ? t.accentInk : t.muted;
        return (
          <Pressable key={o.id} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => onChange(o.id)}
            style={wide
              ? { flexDirection: 'row', alignItems: 'center', gap: 7, paddingVertical: 8, paddingHorizontal: 16, borderRadius: 999, borderWidth: 1, borderColor: on ? t.accent : t.border, backgroundColor: on ? t.accent : 'transparent' }
              : { flex: 1, alignItems: 'center', paddingVertical: 9, borderRadius: 999, backgroundColor: on ? t.accent : 'transparent' }}>
            {wide && o.icon ? <MaterialCommunityIcons name={o.icon} size={18} color={ink} /> : null}
            <Text style={{ color: ink, fontWeight: '800', fontSize: 14 }}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Toggle({ label, value, onChange, hint }: { label: string; value: boolean; onChange(v: boolean): void; hint?: string }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <View style={{ flex: 1 }}>
        <Text style={{ color: t.text, fontSize: 15, fontWeight: '600' }}>{label}</Text>
        {hint ? <Text style={{ color: t.muted, fontSize: 12 }}>{hint}</Text> : null}
      </View>
      <Switch value={value} onValueChange={onChange} accessibilityLabel={label} trackColor={{ true: t.accent, false: t.surface2 }} thumbColor="#fff" />
    </View>
  );
}

/** A number with − and + buttons. */
export function Stepper({ label, value, onChange, min = 0, max = 1000, step = 1, suffix }: { label: string; value: number; onChange(v: number): void; min?: number; max?: number; step?: number; suffix?: string }) {
  const t = useTheme();
  const btn = (txt: string, delta: number) => (
    <Pressable accessibilityRole="button" accessibilityLabel={`${delta < 0 ? 'Less' : 'More'} ${label}`} onPress={() => onChange(Math.max(min, Math.min(max, value + delta)))}
      style={{ width: 42, height: 42, borderRadius: 14, backgroundColor: t.surface2, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: t.text, fontSize: 22, fontWeight: '700' }}>{txt}</Text>
    </Pressable>
  );
  return (
    <View style={{ gap: 6 }}>
      <Text style={[styles.label, { color: t.muted }]}>{label}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        {btn('−', -step)}
        <Text style={{ color: t.text, fontSize: 18, fontWeight: '800', minWidth: 64, textAlign: 'center' }}>{value}{suffix ? ` ${suffix}` : ''}</Text>
        {btn('+', step)}
      </View>
    </View>
  );
}

export function Label({ children }: { children: ReactNode }) {
  const t = useTheme();
  return <Text style={[styles.label, { color: t.muted }]}>{children}</Text>;
}

/** Small overlapping circles for the people something is for. */
export function Faces({ people, size = 24 }: { people: (Face & Pick<Person, 'id'>)[]; size?: number }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row' }}>
      {people.slice(0, 4).map((p, i) => (
        <View key={p.id} style={{ marginLeft: i ? -size * 0.3 : 0, borderRadius: size, borderWidth: 2, borderColor: t.surface }}>
          <Avatar person={p} size={size} />
        </View>
      ))}
    </View>
  );
}
