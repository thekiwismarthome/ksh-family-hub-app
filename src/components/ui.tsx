import { type ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View, type StyleProp, type TextInputProps, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSegments } from 'expo-router';
import { useTheme } from '@/theme/theme';
import type { Person } from '@/core/people';
import { displayName } from '@/core/people';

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

export function Chip({ label, on, onPress, color }: { label: string; on?: boolean; onPress(): void; color?: string }) {
  const t = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: !!on }} onPress={onPress}
      style={[styles.chip, { borderColor: on ? (color ?? t.accent) : t.border, backgroundColor: on ? (color ?? t.accent) : 'transparent' }]}>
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

/** The person's circle: their picture, or their emoji on their colour. */
export function Avatar({ person, size = 44 }: { person: Pick<Person, 'emoji' | 'color'>; size?: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: person.color, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontSize: size * 0.52 }}>{person.emoji}</Text>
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
 */
export function Screen({ title, children, right, back }: { title: string; children: ReactNode; right?: ReactNode; back?: () => void }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const inTabs = useSegments()[0] === '(tabs)';
  return (
    <View style={{ flex: 1, backgroundColor: t.bg, paddingTop: insets.top, paddingBottom: inTabs ? 0 : insets.bottom }}>
      <View style={styles.topbar}>
        {back ? <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={back} hitSlop={12}><Text style={{ color: t.text, fontSize: 26 }}>‹</Text></Pressable> : null}
        <Text accessibilityRole="header" style={[styles.pageTitle, { color: t.text }]} numberOfLines={1}>{title}</Text>
        {right}
      </View>
      {children}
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
});

// ---- more shared pieces ------------------------------------------------------------------------------------------------

/** A panel that slides up over the page. */
export function Sheet({ visible, onClose, children, title, full }: { visible: boolean; onClose(): void; children: ReactNode; title?: string; full?: boolean }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.5)' }}>
        <Pressable style={{ flex: 1 }} onPress={onClose} accessibilityLabel="Close" />
        <View style={{ backgroundColor: t.sheet, borderTopLeftRadius: 28, borderTopRightRadius: 28, maxHeight: full ? '94%' : '90%', paddingBottom: insets.bottom + 8 }}>
          <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={{ padding: 20, gap: 16 }}>
            {title ? <Title>{title}</Title> : null}
            {children}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/** A row of tabs, one chosen. */
export function Segmented<T extends string>({ options, value, onChange }: { options: { id: T; label: string }[]; value: T; onChange(v: T): void }) {
  const t = useTheme();
  return (
    <View accessibilityRole="tablist" style={{ flexDirection: 'row', backgroundColor: t.surface2, borderRadius: 999, padding: 4, gap: 4 }}>
      {options.map(o => {
        const on = o.id === value;
        return (
          <Pressable key={o.id} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => onChange(o.id)}
            style={{ flex: 1, alignItems: 'center', paddingVertical: 9, borderRadius: 999, backgroundColor: on ? t.accent : 'transparent' }}>
            <Text style={{ color: on ? t.accentInk : t.muted, fontWeight: '800', fontSize: 14 }}>{o.label}</Text>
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
export function Faces({ people, size = 24 }: { people: Pick<Person, 'id' | 'emoji' | 'color'>[]; size?: number }) {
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
