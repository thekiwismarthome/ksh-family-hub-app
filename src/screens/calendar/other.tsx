import { useState } from 'react';
import { Text, View } from 'react-native';
import { Body, Button, Card, Sheet, Title, Toggle } from '@/components/ui';
import { dayLabel } from '@/core/chores-view';
import { timeText } from '@/core/calendar-view';
import { HA_COLOUR, type HaEvent } from '@/core/ha-calendar';
import { useApp } from '@/data/app-context';
import { useTheme } from '@/theme/theme';
import { useCalendarActions } from './actions';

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

/** For grown-ups: which of Home Assistant's calendars show next to the family's own. Shared with the hub. */
export function HaCalendarsCard() {
  const { calendarData, haCalendars, sync } = useApp();
  const { isAdult, setCalendars } = useCalendarActions();
  const picked = calendarData.settings.ha_calendars;
  const [open, setOpen] = useState(false);
  if (!isAdult || !sync.config.enabled) return null;
  const toggle = async (entity: string, on: boolean) => {
    await setCalendars(on ? [...picked, entity] : picked.filter(e => e !== entity));
    void sync.refreshCalendars();
  };
  const names = picked.map(e => haCalendars.find(c => c.entity === e)?.name ?? e);
  return (
    <Card style={{ gap: 8 }}>
      <Title>Home Assistant calendars</Title>
      <Body muted style={{ fontSize: 13 }}>{names.length ? `Showing ${names.join(', ')}.` : 'Show holidays, school or other calendars here too.'}</Body>
      <Button kind="quiet" label="Choose calendars" onPress={() => setOpen(true)} style={{ paddingVertical: 8 }} />
      <Sheet visible={open} onClose={() => setOpen(false)} title="Home Assistant calendars" full>
        <Body muted>The choice is shared with the hub.</Body>
        {haCalendars.map(c => <Toggle key={c.entity} label={c.name} hint={c.entity} value={picked.includes(c.entity)} onChange={on => { void toggle(c.entity, on); }} />)}
        {!haCalendars.length ? <Body muted>No calendars have arrived from Home Assistant yet. They appear after the next sync.</Body> : null}
        <Button label="Done" onPress={() => setOpen(false)} />
      </Sheet>
    </Card>
  );
}

export const haKey = (h: HaEvent): string => `h${h.calendar}|${h.date}|${h.start_time ?? ''}|${h.title}`;
