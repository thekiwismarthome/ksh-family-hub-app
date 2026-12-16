// The hub's form controls, so the app's sheets look and work like the ones in Home Assistant:
// plain bold labels, segmented choices, round steppers, switch rows and one Delete / Save row.
import { useState, type ReactNode } from 'react';
import { Pressable, View, type TextInputProps } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { longDay } from '@/components/date-pick';
import { Text, TextInput } from '@/components/text';
import { Avatar } from '@/components/ui';
import { WEEKDAYS, addMonths, monthGrid, monthTitle } from '@/core/calendar-view';
import { firstOfMonth } from '@/core/dates';
import { displayName, type Person } from '@/core/people';
import { useApp } from '@/data/app-context';
import { useTheme } from '@/theme/theme';

export const DANGER = '#e8685a';

/** A label, with a quiet note after it, above whatever it names. */
export function Group({ label, note, children }: { label?: string; note?: string; children: ReactNode }) {
  const t = useTheme();
  return (
    <View style={{ gap: 7 }}>
      {label ? (
        <Text style={{ color: t.text, fontSize: 13.5, fontWeight: '700' }}>
          {label}{note ? <Text style={{ color: t.muted, fontSize: 12.5, fontWeight: '500' }}>  {note}</Text> : null}
        </Text>
      ) : null}
      {children}
    </View>
  );
}

export function Hint({ children, warn }: { children: ReactNode; warn?: boolean }) {
  const t = useTheme();
  return <Text style={{ color: warn ? DANGER : t.muted, fontSize: 12.5, lineHeight: 17, fontWeight: warn ? '700' : '500' }}>{children}</Text>;
}

/** A text box. `label` is also what a screen reader calls it. */
export function Input({ label, note, style, a11y, ...props }: TextInputProps & { label?: string; note?: string; a11y?: string }) {
  const t = useTheme();
  const [focus, setFocus] = useState(false);
  return (
    <Group label={label} note={note}>
      <TextInput placeholderTextColor={t.muted} accessibilityLabel={a11y ?? label} {...props}
        onFocus={e => { setFocus(true); props.onFocus?.(e); }} onBlur={e => { setFocus(false); props.onBlur?.(e); }}
        style={[{ color: t.text, backgroundColor: t.surface, borderColor: focus ? t.accent : t.border, borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 11, fontSize: 15 }, style]} />
    </Group>
  );
}

/** One of a few, side by side in one pill. */
export function Seg<T extends string>({ options, value, onChange }: { options: readonly (readonly [T, string])[]; value: T | undefined; onChange(v: T): void }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', borderWidth: 1, borderColor: t.border, borderRadius: 999, overflow: 'hidden' }}>
      {options.map(([id, label]) => (
        <Pressable key={id} accessibilityRole="button" accessibilityState={{ selected: value === id }} onPress={() => onChange(id)}
          style={{ flex: 1, alignItems: 'center', paddingVertical: 10, paddingHorizontal: 4, backgroundColor: value === id ? t.accent : 'transparent' }}>
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ color: value === id ? t.accentInk : t.muted, fontWeight: '700', fontSize: 14 }}>{label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

export function Chips({ children }: { children: ReactNode }) {
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{children}</View>;
}

export function HubChip({ label, on, onPress, person }: { label: string; on?: boolean; onPress(): void; person?: Person }) {
  const t = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: !!on }} onPress={onPress}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderRadius: 999, borderColor: on ? t.accent : t.border, backgroundColor: on ? t.accent : 'transparent', paddingVertical: person ? 5 : 7, paddingLeft: person ? 6 : 14, paddingRight: 14 }}>
      {person ? <Avatar person={person} size={22} /> : null}
      <Text style={{ color: on ? t.accentInk : t.muted, fontWeight: '600', fontSize: 13.5 }}>{label}</Text>
    </Pressable>
  );
}

/** "Anyone" or "Everyone", then one chip each. Nobody picked means all of them. */
export function PeopleChips({ people, value, onChange, all }: { people: Person[]; value: string[]; onChange(v: string[]): void; all: string }) {
  return (
    <Chips>
      <HubChip label={all} on={!value.length} onPress={() => onChange([])} />
      {people.map(p => <HubChip key={p.id} label={displayName(p)} person={p} on={value.includes(p.id)} onPress={() => onChange(value.includes(p.id) ? value.filter(x => x !== p.id) : [...value, p.id])} />)}
    </Chips>
  );
}

/** − [number] + with what it counts after it. The number can be typed too. */
export function RoundStepper({ label, value, onChange, min = 0, max = 100000, step = 1, suffix }: { label: string; value: number; onChange(v: number): void; min?: number; max?: number; step?: number; suffix?: string }) {
  const t = useTheme();
  const clamp = (n: number) => Math.max(min, Math.min(max, n));
  const btn = (txt: string, delta: number) => (
    <Pressable accessibilityRole="button" accessibilityLabel={`${delta < 0 ? 'Less' : 'More'}: ${label}`} onPress={() => onChange(clamp(value + delta))}
      style={({ pressed }) => ({ width: 42, height: 42, borderRadius: 21, borderWidth: 1, borderColor: t.border, backgroundColor: t.surface2, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.7 : 1 })}>
      <Text style={{ color: t.text, fontSize: 20, fontWeight: '800' }}>{txt}</Text>
    </Pressable>
  );
  return (
    <Group label={label}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        {btn('−', -step)}
        <TextInput value={String(value)} keyboardType="number-pad" accessibilityLabel={label} selectTextOnFocus
          onChangeText={v => onChange(Math.min(max, Number(v.replace(/\D/g, '')) || 0))} onBlur={() => onChange(clamp(value))}
          style={{ width: 90, textAlign: 'center', color: t.text, backgroundColor: t.surface, borderColor: t.border, borderWidth: 1, borderRadius: 14, paddingVertical: 9, fontSize: 15 }} />
        {btn('+', step)}
        {suffix ? <Text style={{ color: t.muted, fontSize: 13.5 }}>{suffix}</Text> : null}
      </View>
    </Group>
  );
}

export function SwitchRow({ label, value, onChange }: { label: string; value: boolean; onChange(v: boolean): void }) {
  const t = useTheme();
  return (
    <Pressable accessibilityRole="switch" accessibilityState={{ checked: value }} accessibilityLabel={label} onPress={() => onChange(!value)}
      style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingVertical: 8, paddingHorizontal: 4 }}>
      <Text style={{ flex: 1, color: t.text, fontSize: 14, fontWeight: '600' }}>{label}</Text>
      <View style={{ width: 46, height: 28, borderRadius: 999, padding: 3, backgroundColor: value ? t.accent : 'rgba(150,170,190,0.35)', alignItems: value ? 'flex-end' : 'flex-start' }}>
        <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: '#fff' }} />
      </View>
    </Pressable>
  );
}

/** A box that opens its choices underneath, like a drop-down. */
export function Select<T extends string | number | null>({ label, options, value, onChange }: { label: string; options: readonly (readonly [T, string])[]; value: T; onChange(v: T): void }) {
  const t = useTheme();
  const [open, setOpen] = useState(false);
  const current = options.find(([v]) => v === value)?.[1] ?? '';
  return (
    <Group label={label}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={`${label}: ${current}`} onPress={() => setOpen(o => !o)}
        style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: t.surface, borderColor: open ? t.accent : t.border, borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 11 }}>
        <Text style={{ flex: 1, color: t.text, fontSize: 15 }}>{current}</Text>
        <MaterialCommunityIcons name={open ? 'chevron-up' : 'chevron-down'} size={20} color={t.muted} />
      </Pressable>
      {open ? (
        <View style={{ borderColor: t.border, borderWidth: 1, borderRadius: 14, backgroundColor: t.surface, overflow: 'hidden' }}>
          {options.map(([v, l]) => (
            <Pressable key={String(v)} accessibilityRole="button" accessibilityState={{ selected: v === value }} onPress={() => { onChange(v); setOpen(false); }}
              style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 11, backgroundColor: pressed ? t.surface2 : 'transparent' })}>
              <Text style={{ flex: 1, color: v === value ? t.accent : t.text, fontSize: 15, fontWeight: v === value ? '800' : '500' }}>{l}</Text>
              {v === value ? <MaterialCommunityIcons name="check" size={18} color={t.accent} /> : null}
            </Pressable>
          ))}
        </View>
      ) : null}
    </Group>
  );
}

/** A date in a box; tapping it opens a small month to choose from. With `onClear` it may be left empty. */
export function DateField({ label, note, value, onChange, onClear, min }: { label: string; note?: string; value: string | null | undefined; onChange(v: string): void; onClear?: () => void; min?: string }) {
  const t = useTheme();
  const { today } = useApp();
  const [shown, setShown] = useState<string | null>(null); // the month on show, null while closed
  const arrow = (icon: 'chevron-double-left' | 'chevron-left' | 'chevron-right' | 'chevron-double-right', name: string, months: number) => (
    <Pressable accessibilityRole="button" accessibilityLabel={name} hitSlop={4} onPress={() => setShown(m => addMonths(m!, months))}
      style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: t.surface2 }}>
      <MaterialCommunityIcons name={icon} size={20} color={t.text} />
    </Pressable>
  );
  return (
    <Group label={label} note={note}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: !!shown }} accessibilityLabel={`${label}: ${value ? longDay(value) : 'not set'}`}
          onPress={() => setShown(s => (s ? null : firstOfMonth(value || min || today)))}
          style={{ flex: 1, flexDirection: 'row', alignItems: 'center', backgroundColor: t.surface, borderColor: shown ? t.accent : t.border, borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 11 }}>
          <Text style={{ flex: 1, color: value ? t.text : t.muted, fontSize: 15 }}>{value ? longDay(value) : 'Pick a date'}</Text>
          <MaterialCommunityIcons name="calendar-month-outline" size={20} color={t.muted} />
        </Pressable>
        {onClear && value ? (
          <Pressable accessibilityRole="button" accessibilityLabel={`Clear ${label}`} onPress={() => { onClear(); setShown(null); }} hitSlop={6}>
            <Text style={{ color: t.accent, fontWeight: '700', fontSize: 13.5 }}>Clear</Text>
          </Pressable>
        ) : null}
      </View>
      {shown ? (
        <View style={{ borderColor: t.border, borderWidth: 1, borderRadius: 16, backgroundColor: t.surface, padding: 8, gap: 4 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            {arrow('chevron-double-left', 'A year earlier', -12)}
            {arrow('chevron-left', 'Previous month', -1)}
            <Text style={{ flex: 1, textAlign: 'center', color: t.text, fontWeight: '800' }}>{monthTitle(shown)}</Text>
            {arrow('chevron-right', 'Next month', 1)}
            {arrow('chevron-double-right', 'A year later', 12)}
          </View>
          <View style={{ flexDirection: 'row' }}>
            {WEEKDAYS.map(d => <Text key={d} style={{ flex: 1, textAlign: 'center', color: t.muted, fontSize: 11, fontWeight: '800' }}>{d.slice(0, 2)}</Text>)}
          </View>
          {monthGrid(shown).map((week, i) => (
            <View key={i} style={{ flexDirection: 'row' }}>
              {week.map(d => {
                const on = d === value;
                const off = !!min && d < min;
                return (
                  <Pressable key={d} disabled={off} accessibilityRole="button" accessibilityLabel={longDay(d)} accessibilityState={{ selected: on, disabled: off }}
                    onPress={() => { onChange(d); setShown(null); }} style={{ flex: 1, height: 38, alignItems: 'center', justifyContent: 'center' }}>
                    <View style={{ width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? t.accent : 'transparent' }}>
                      <Text style={{ color: on ? t.accentInk : t.text, opacity: off || d.slice(0, 7) !== shown.slice(0, 7) ? 0.35 : 1, fontSize: 13.5, fontWeight: '700' }}>{Number(d.slice(8))}</Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          ))}
        </View>
      ) : null}
    </Group>
  );
}

/** The bottom of a sheet: Delete (when there is something to delete) beside a wide Save. */
export function Actions({ save, onSave, remove, onRemove, disabled }: { save: string; onSave(): void; remove?: string; onRemove?: () => void; disabled?: boolean }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', gap: 10, marginTop: 4 }}>
      {onRemove ? (
        <Pressable accessibilityRole="button" onPress={onRemove}
          style={({ pressed }) => ({ borderWidth: 1, borderColor: 'rgba(232,104,90,0.5)', borderRadius: 999, paddingHorizontal: 20, paddingVertical: 11, justifyContent: 'center', opacity: pressed ? 0.7 : 1 })}>
          <Text style={{ color: DANGER, fontWeight: '700' }}>{remove ?? 'Delete'}</Text>
        </Pressable>
      ) : null}
      <Pressable accessibilityRole="button" disabled={disabled} onPress={onSave}
        style={({ pressed }) => ({ flex: 1, alignItems: 'center', backgroundColor: t.accent, borderRadius: 999, paddingVertical: 12, opacity: disabled ? 0.45 : pressed ? 0.8 : 1 })}>
        <Text style={{ color: t.accentInk, fontWeight: '800', fontSize: 15 }}>{save}</Text>
      </Pressable>
    </View>
  );
}
