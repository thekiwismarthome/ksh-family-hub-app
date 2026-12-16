import { View } from 'react-native';
import { Body, Button, Sheet } from '@/components/ui';
import { dayLabel } from '@/core/chores-view';
import { timeText } from '@/core/calendar-view';
import { HA_COLOUR, type HaEvent } from '@/core/ha-calendar';
import { useApp } from '@/data/app-context';
import { useTheme } from '@/theme/theme';
import { Text } from '@/components/text';

/** An event from one of Home Assistant's other calendars. It is changed where it comes from, so here it is only read. */
export function HaDetail({ event, onClose }: { event: HaEvent | null; onClose(): void }) {
  const t = useTheme();
  const { today } = useApp();
  if (!event) return null;
  return (
    <Sheet visible onClose={onClose} title={`🗓️ ${event.title}`}>
      <Text style={{ color: t.text, fontSize: 16 }}>{dayLabel(event.date, today)} · {timeText(event)}</Text>
      {event.location ? <Body>{event.location}</Body> : null}
      {event.notes ? <Body muted>{event.notes}</Body> : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: HA_COLOUR }} />
        <Body muted>From the Home Assistant calendar “{event.name}”.</Body>
      </View>
      <Button kind="quiet" label="Close" onPress={onClose} />
    </Sheet>
  );
}

export const haKey = (h: HaEvent): string => `h${h.calendar}|${h.date}|${h.start_time ?? ''}|${h.title}`;
