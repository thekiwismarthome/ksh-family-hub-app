// The small pieces the hub's Chores page is built from (section headings, a card of rows, a row, pills and little
// buttons), so every Chores tab here looks like the one in Home Assistant.
import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { ReactNode } from 'react';
import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native';
import { Text } from '@/components/text';
import { Avatar, Faces } from '@/components/ui';
import type { Person } from '@/core/people';
import { useTheme } from '@/theme/theme';

export const GOLD = '#e2ac3f';
export const RED = '#e8685a';
export const ORANGE = '#f59a4d';
export const GREEN = '#4fd1a1';

type Icon = keyof typeof MaterialCommunityIcons.glyphMap;

/** "WAITING FOR APPROVAL", with an optional little count beside it. */
export function H3({ children, count, late, right }: { children: ReactNode; count?: number | string; late?: boolean; right?: ReactNode }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 18, marginBottom: 8, marginHorizontal: 4 }}>
      <Text accessibilityRole="header" style={{ color: late ? RED : t.muted, fontSize: 12, fontWeight: '800', letterSpacing: 1, textTransform: 'uppercase' }}>{children}</Text>
      {count !== undefined && count !== 0 ? (
        <View style={{ backgroundColor: late ? RED : t.accent, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 1 }}>
          <Text style={{ color: late ? '#2a0a07' : t.accentInk, fontSize: 11, fontWeight: '800' }}>{count}</Text>
        </View>
      ) : null}
      {right ? <View style={{ marginLeft: 'auto' }}>{right}</View> : null}
    </View>
  );
}

export function H4({ children }: { children: ReactNode }) {
  const t = useTheme();
  return <Text style={{ color: t.muted, fontSize: 13, fontWeight: '700', marginTop: 14, marginBottom: 6, marginHorizontal: 4 }}>{children}</Text>;
}

export function Muted({ children, style }: { children: ReactNode; style?: object }) {
  const t = useTheme();
  return <Text style={[{ color: t.muted, fontSize: 13.5, lineHeight: 20, marginVertical: 6, marginHorizontal: 2 }, style]}>{children}</Text>;
}

/** A rounded box that holds rows, with a line between them. */
export function ListCard({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  return <View style={[{ backgroundColor: t.surface, borderColor: t.border, borderWidth: 1, borderRadius: 20, overflow: 'hidden' }, style]}>{children}</View>;
}

/** The round picture tile that holds a chore's or reward's emoji. */
export function EmojiTile({ emoji, size = 42, tint }: { emoji: string; size?: number; tint?: string }) {
  const t = useTheme();
  return (
    <View style={{ width: size, height: size, borderRadius: size * 0.33, backgroundColor: tint ?? t.surface2, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontSize: size * 0.62 }}>{emoji}</Text>
    </View>
  );
}

/** The faces of who something is for; nobody means anyone. */
export function WhoFaces({ people, size = 34 }: { people: Person[]; size?: number }) {
  const t = useTheme();
  if (!people.length) {
    return (
      <View accessibilityLabel="Anyone" style={{ width: size, alignItems: 'center' }}>
        <MaterialCommunityIcons name="account-group-outline" size={26} color={t.muted} />
      </View>
    );
  }
  return <Faces people={people} size={size} />;
}

/** One line in a ListCard: faces, a picture, words, and something at the end. `who` paints the coloured edge. */
export function Row({ who, lead, emoji, title, sub, right, onPress, strike, last, label, small, children }: {
  who?: Person | null; lead?: ReactNode; emoji?: string; title: ReactNode; sub?: ReactNode; right?: ReactNode; onPress?: () => void;
  strike?: boolean; last?: boolean; label?: string; small?: boolean; children?: ReactNode;
}) {
  const t = useTheme();
  const body = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: small ? 9 : 12, paddingHorizontal: 14 }}>
      {lead}
      {emoji ? <EmojiTile emoji={emoji} /> : null}
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Text style={{ color: t.text, fontSize: 15.5, fontWeight: '700', textDecorationLine: strike ? 'line-through' : 'none', opacity: strike ? 0.65 : 1 }}>{title}</Text>
        {sub ? <Text style={{ color: t.muted, fontSize: 12.5 }}>{sub}</Text> : null}
        {children}
      </View>
      {right}
    </View>
  );
  const edge = who ? <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 4, backgroundColor: who.color }} /> : null;
  const line = { borderBottomWidth: last ? 0 : 1, borderBottomColor: t.border } as const;
  return onPress ? (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [line, { backgroundColor: pressed ? t.surface2 : 'transparent' }]}>{body}{edge}</Pressable>
  ) : <View style={line}>{body}{edge}</View>;
}

/** The status at the end of a row: "Waiting", "✓ +2", "1/5", "Start". */
export function Pill({ label, tone, onPress, disabled, a11y }: { label: string; tone?: 'wait' | 'ok'; onPress?: () => void; disabled?: boolean; a11y?: string }) {
  const t = useTheme();
  const colour = tone === 'wait' ? ORANGE : tone === 'ok' ? GREEN : t.muted;
  const border = tone === 'wait' ? `${ORANGE}80` : tone === 'ok' ? `${GREEN}8c` : t.border;
  return (
    <Pressable accessibilityRole={onPress ? 'button' : undefined} accessibilityLabel={a11y ?? label} disabled={!onPress || disabled} onPress={onPress}
      style={{ borderWidth: 1, borderColor: border, backgroundColor: t.surface2, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6, opacity: disabled ? 0.55 : 1 }}>
      <Text style={{ color: colour, fontSize: 12.5, fontWeight: '800' }}>{label}</Text>
    </Pressable>
  );
}

/** A small button: a tick and a word, or just an icon in a circle. */
export function Mini({ label, icon, ok, round, onPress, disabled, a11y }: { label?: string; icon?: Icon; ok?: boolean; round?: boolean; onPress(): void; disabled?: boolean; a11y?: string }) {
  const t = useTheme();
  const fg = ok ? t.accentInk : t.text;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={a11y ?? label} disabled={disabled} onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, borderWidth: ok ? 0 : 1, borderColor: t.border, backgroundColor: ok ? t.accent : t.surface2,
        borderRadius: 999, paddingHorizontal: round ? 0 : 12, paddingVertical: round ? 0 : 7, width: round ? 40 : undefined, height: round ? 40 : undefined,
        opacity: disabled ? 0.55 : pressed ? 0.8 : 1,
      })}>
      {icon ? <MaterialCommunityIcons name={icon} size={round ? 20 : 18} color={fg} /> : null}
      {label ? <Text style={{ color: fg, fontSize: 13, fontWeight: '700' }}>{label}</Text> : null}
    </Pressable>
  );
}

/** The big round tick at the end of a chore. */
export function CheckButton({ onPress, disabled, label }: { onPress(): void; disabled?: boolean; label: string }) {
  const t = useTheme();
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: false, disabled: !!disabled }} accessibilityLabel={label} disabled={disabled} onPress={onPress} hitSlop={4}
      style={{ width: 44, height: 44, borderRadius: 22, borderWidth: 2, borderColor: t.muted, alignItems: 'center', justifyContent: 'center', opacity: disabled ? 0.55 : 1 }}>
      <MaterialCommunityIcons name="check" size={24} color={t.muted} />
    </Pressable>
  );
}

/** A pill-shaped blue button with an icon: "+ Add chore". */
export function Primary({ label, icon, onPress, style }: { label: string; icon?: Icon; onPress(): void; style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
      style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: t.accent, borderRadius: 999, paddingHorizontal: 18, paddingVertical: 10, opacity: pressed ? 0.85 : 1 }, style]}>
      {icon ? <MaterialCommunityIcons name={icon} size={20} color={t.accentInk} /> : null}
      <Text style={{ color: t.accentInk, fontWeight: '800', fontSize: 15 }}>{label}</Text>
    </Pressable>
  );
}

/** A text link with an icon: "Seasonal jobs". */
export function LinkButton({ label, icon, onPress }: { label: string; icon?: Icon; onPress(): void }) {
  const t = useTheme();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} hitSlop={6} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 8, paddingHorizontal: 4, alignSelf: 'flex-start' }}>
      {icon ? <MaterialCommunityIcons name={icon} size={18} color={t.accent} /> : null}
      <Text style={{ color: t.accent, fontWeight: '700', fontSize: 15 }}>{label}</Text>
    </Pressable>
  );
}

/** A big emoji, a few words, and (maybe) a button: what a tab shows when there is nothing in it. */
export function Empty({ emoji, text, action }: { emoji: string; text: string; action?: ReactNode }) {
  const t = useTheme();
  return (
    <View style={{ alignItems: 'center', gap: 8, paddingVertical: 26, paddingHorizontal: 10 }}>
      <Text style={{ fontSize: 44 }}>{emoji}</Text>
      <Text style={{ color: t.muted, fontSize: 15, textAlign: 'center' }}>{text}</Text>
      {action}
    </View>
  );
}

export function Bar({ value, tone, style }: { value: number; tone?: string; style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  return (
    <View style={[{ height: 6, borderRadius: 3, backgroundColor: t.surface2, overflow: 'hidden' }, style]}>
      <View style={{ width: `${Math.max(0, Math.min(100, value * 100))}%`, height: '100%', backgroundColor: tone ?? t.accent }} />
    </View>
  );
}

/** Pick someone to look at: "Everyone" and each person, with their face. */
export function PersonChips({ people, value, onChange, hideEveryone }: { people: Person[]; value: string | null; onChange(id: string | null): void; hideEveryone?: boolean }) {
  const t = useTheme();
  const chip = (id: string | null, name: string, p?: Person) => {
    const on = value === id;
    return (
      <Pressable key={id ?? 'all'} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => onChange(id)}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 7, borderRadius: 999, borderWidth: 1, borderColor: on ? 'transparent' : t.border, backgroundColor: on ? t.accent : 'transparent', paddingVertical: p ? 5 : 8, paddingLeft: p ? 6 : 14, paddingRight: 14 }}>
        {p ? <Avatar person={p} size={24} /> : null}
        <Text style={{ color: on ? t.accentInk : t.muted, fontWeight: '600', fontSize: 14 }}>{name}</Text>
      </Pressable>
    );
  };
  return (
    <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginVertical: 8 }}>
      {hideEveryone ? null : chip(null, 'Everyone')}
      {people.map(p => chip(p.id, p.preferredName.trim() || p.name, p))}
    </View>
  );
}
