import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Body, Button, Sheet, Title, Toggle } from '@/components/ui';
import { dayLabel } from '@/core/chores-view';
import { timeText } from '@/core/calendar-view';
import { HA_COLOUR, type HaEvent } from '@/core/ha-calendar';
import { useApp } from '@/data/app-context';
import { useTheme } from '@/theme/theme';
import { useCalendarActions } from './actions';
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

/**
 * The cog at the top of the calendar, for grown-ups: show chores on the calendar, and which of Home Assistant's other
 * calendars show next to the family's own. The choice of calendars is shared with the hub.
 */
export function CalendarSettingsButton() {
  const t = useTheme();
  const { calendarData, haCalendars, sync } = useApp();
  const { isAdult, setCalendars, setShowChores } = useCalendarActions();
  const picked = calendarData.settings.ha_calendars;
  const [open, setOpen] = useState(false);
  if (!isAdult) return null;
  const toggle = async (entity: string, on: boolean) => {
    await setCalendars(on ? [...picked, entity] : picked.filter(e => e !== entity));
    void sync.refreshCalendars();
  };
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel="Calendar settings" onPress={() => setOpen(true)} hitSlop={6}
        style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderColor: t.border, backgroundColor: t.surface, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.7 : 1 })}>
        <MaterialCommunityIcons name="cog-outline" size={24} color={t.muted} />
      </Pressable>
      <Sheet visible={open} onClose={() => setOpen(false)} title="Calendar settings" full>
        <Toggle label="Show chores on the calendar" hint="Chores due each day appear with the events" value={calendarData.settings.show_chores} onChange={setShowChores} />
        {sync.config.enabled ? (
          <>
            <Title>Home Assistant calendars</Title>
            <Body muted>Show holidays, school or other calendars here too. The choice is shared with the hub.</Body>
            {haCalendars.map(c => <Toggle key={c.entity} label={c.name} hint={c.entity} value={picked.includes(c.entity)} onChange={on => { void toggle(c.entity, on); }} />)}
            {!haCalendars.length ? <Body muted>No calendars have arrived from Home Assistant yet. They appear after the next sync.</Body> : null}
          </>
        ) : null}
        <Button label="Done" onPress={() => setOpen(false)} />
      </Sheet>
    </>
  );
}

export const haKey = (h: HaEvent): string => `h${h.calendar}|${h.date}|${h.start_time ?? ''}|${h.title}`;
