import { View } from 'react-native';
import { Button, Label } from '@/components/ui';
import { shiftDay } from '@/core/calendar-view';
import { useTheme } from '@/theme/theme';
import { Text } from '@/components/text';

export const longDay = (day: string): string => new Date(`${day}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });

/** Pick a date with buttons for years, months and days, so a birthday ten years back is not ten hundred taps. */
export function DatePick({ label, value, onChange }: { label: string; value: string; onChange(v: string): void }) {
  const t = useTheme();
  const b = (txt: string, unit: 'day' | 'month' | 'year', n: number) => <Button key={txt} kind="quiet" label={txt} onPress={() => onChange(shiftDay(value, unit, n))} style={{ paddingHorizontal: 0, paddingVertical: 8, flex: 1, minWidth: 0 }} />;
  return (
    <View style={{ gap: 6 }}>
      <Label>{label}</Label>
      <Text style={{ color: t.text, fontWeight: '800', fontSize: 17 }}>{longDay(value)}</Text>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        {b('−Y', 'year', -1)}{b('−M', 'month', -1)}{b('−D', 'day', -1)}{b('+D', 'day', 1)}{b('+M', 'month', 1)}{b('+Y', 'year', 1)}
      </View>
    </View>
  );
}
