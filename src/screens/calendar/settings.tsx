// The Settings tab, as the hub draws it: where the day card goes, which side the faces sit, what shows on the calendar,
// and which of Home Assistant's calendars show next to the family's own.
import { Pressable, View } from 'react-native';
import { Text } from '@/components/text';
import { Toggle } from '@/components/ui';
import { CATEGORY_COLOURS, CATEGORY_EMOJI, CATEGORY_LABELS } from '@/core/calendar-view';
import { CATEGORIES } from '@/core/calendar-logic';
import { HA_COLOUR } from '@/core/ha-calendar';
import { useApp } from '@/data/app-context';
import { useTheme } from '@/theme/theme';
import { H3, ListCard, Muted, Pill } from '@/screens/chores/hub-bits';
import { useCalendarActions } from './actions';
import { CHORE_COLOUR } from './rows';
import type { CalendarPrefs, CalView } from './prefs';

function Seg<T extends string>({ value, options, onChange }: { value: T; options: [T, string][]; onChange(v: T): void }) {
  const t = useTheme();
  return (
    <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', borderWidth: 1, borderColor: t.border, borderRadius: 999, overflow: 'hidden' }}>
      {options.map(([v, l]) => (
        <Pressable key={v} accessibilityRole="radio" accessibilityState={{ checked: value === v }} onPress={() => onChange(v)}
          style={{ flex: 1, alignItems: 'center', paddingVertical: 9, backgroundColor: value === v ? t.accent : 'transparent' }}>
          <Text style={{ color: value === v ? t.accentInk : t.muted, fontWeight: '700' }}>{l}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const VIEW_LABELS: [CalView, string][] = [['day', 'Day'], ['week', 'Week'], ['agenda', 'Agenda'], ['month', 'Month']];

export function CalendarSettings({ prefs, change }: { prefs: CalendarPrefs; change(patch: Partial<CalendarPrefs>): void }) {
  const t = useTheme();
  const { calendarData, haCalendars, sync } = useApp();
  const { isAdult, setCalendars, setShowChores } = useCalendarActions();
  const picked = calendarData.settings.ha_calendars;
  const toggleHa = async (entity: string, on: boolean) => {
    await setCalendars(on ? [...picked, entity] : picked.filter(e => e !== entity));
    void sync.refreshCalendars();
  };
  const row = (last: boolean, children: React.ReactNode) => (
    <View style={{ paddingVertical: 12, paddingHorizontal: 16, borderBottomWidth: last ? 0 : 1, borderBottomColor: t.border, gap: 8 }}>{children}</View>
  );
  const label = (s: string) => <Text style={{ color: t.text, fontWeight: '700', fontSize: 13.5 }}>{s}</Text>;
  return (
    <View>
      <H3>Month view</H3>
      <ListCard style={{ padding: 16, gap: 8 }}>
        {label('Where the day card goes (this device)')}
        <Seg value={prefs.pos} onChange={pos => change({ pos })} options={[['right', 'Right'], ['left', 'Left'], ['bottom', 'Bottom'], ['top', 'Top']]} />
        <Muted>The card next to the month lists the chores and events of the day you tap. On a narrow phone it sits below (or above) the month.</Muted>
      </ListCard>

      <H3>Who it belongs to</H3>
      <ListCard style={{ padding: 16, gap: 8 }}>
        {label('Side of each card for the faces (this device)')}
        <Seg value={prefs.face} onChange={face => change({ face })} options={[['left', 'Left'], ['right', 'Right']]} />
        <Muted>Each event and chore shows the face of the people it is for, in their colour. The coloured stripe always stays on the left edge.</Muted>
      </ListCard>

      <H3>Show in the calendar</H3>
      <ListCard>
        {row(false, <Toggle label="Chores" hint={isAdult ? 'Chores on the days they are due. An adult turns this on or off for everyone.' : 'Only an adult can change this.'} value={calendarData.settings.show_chores} onChange={on => { void setShowChores(on); }} />)}
        {calendarData.settings.show_chores ? row(false, (
          <>
            {label('Show chores in these views')}
            <Muted>Just on this device. The Day view is a quick look at today and lets you tick chores off.</Muted>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {VIEW_LABELS.map(([v, l]) => {
                const on = prefs.choreViews.includes(v);
                return (
                  <Pressable key={v} accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={() => change({ choreViews: on ? prefs.choreViews.filter(x => x !== v) : [...prefs.choreViews, v] })}
                    style={{ borderRadius: 999, borderWidth: 1, borderColor: on ? t.accent : t.border, backgroundColor: on ? t.accent : 'transparent', paddingHorizontal: 14, paddingVertical: 6 }}>
                    <Text style={{ color: on ? t.accentInk : t.muted, fontWeight: '600', fontSize: 13.5 }}>{l}</Text>
                  </Pressable>
                );
              })}
            </View>
          </>
        )) : null}
        {row(true, (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: t.text, fontWeight: '600', fontSize: 15 }}>Family events</Text>
              <Text style={{ color: t.muted, fontSize: 12.5 }}>School, sport, appointments, reminders and birthdays added here</Text>
            </View>
            <Pill label="Always" />
          </View>
        ))}
      </ListCard>

      {sync.config.enabled ? (
        <>
          <H3>Home Assistant calendars</H3>
          <ListCard>
            {haCalendars.length ? haCalendars.map((c, i) => row(i === haCalendars.length - 1, (
              <Toggle key={c.entity} label={c.name} hint={c.entity} value={picked.includes(c.entity)} onChange={on => { void toggleHa(c.entity, on); }} />
            ))) : <Text style={{ color: t.muted, padding: 16 }}>No calendars found in Home Assistant yet. They appear after the next sync.</Text>}
          </ListCard>
          <Muted>{isAdult ? 'Calendars you switch on appear next to the family events, read only.' : 'Only an adult can choose which calendars are shown.'} To add more (Google, a school calendar link, a local calendar) set them up in Home Assistant under Settings → Devices & services → Add integration; they show up in this list.</Muted>
        </>
      ) : null}

      <H3>Event types</H3>
      <ListCard style={{ padding: 16, flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {CATEGORIES.map(c => <Legend key={c} colour={CATEGORY_COLOURS[c]} text={`${CATEGORY_EMOJI[c]} ${CATEGORY_LABELS[c]}`} />)}
        <Legend colour={CHORE_COLOUR} text="✅ Chore" />
        <Legend colour={HA_COLOUR} text="🗓️ Home Assistant" />
      </ListCard>
    </View>
  );
}

function Legend({ colour, text }: { colour: string; text: string }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: colour }} />
      <Text style={{ color: t.text, fontSize: 13.5, fontWeight: '600' }}>{text}</Text>
    </View>
  );
}
