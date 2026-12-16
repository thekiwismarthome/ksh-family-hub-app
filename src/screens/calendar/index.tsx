// The calendar, laid out like the hub's page in Home Assistant: Month, Week, Day and Agenda tabs with Settings beside them,
// then the title and ‹ › Today, who to show, and the page itself. Phones and tablets use this one screen.
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { HubTabs, type HubTab } from '@/components/hub-tabs';
import { Text } from '@/components/text';
import { Screen } from '@/components/ui';
import type { CalEvent, Occurrence } from '@/core/calendar-logic';
import { WEEKDAYS, WEEKDAYS_LONG, MONTHS, addMonths, dayEntries, forPerson, monthGrid, monthTitle, weekTitle, type Entry } from '@/core/calendar-view';
import { dayLabel, weekDays } from '@/core/chores-view';
import { addDays, firstOfMonth, monday, parts, weekday, type Day } from '@/core/dates';
import { useApp } from '@/data/app-context';
import { useTheme } from '@/theme/theme';
import { useWide } from '@/theme/layout';
import { CheckButton, H3, Mini, Muted, PersonChips, Primary } from '@/screens/chores/hub-bits';
import { useActions } from '@/screens/chores/actions';
import { useCalendarActions } from './actions';
import { EventDetail, EventForm } from './forms';
import { HaDetail } from './other';
import { useCalendarPrefs, type CalView } from './prefs';
import { CalRow, entryInfo } from './rows';
import { CalendarSettings } from './settings';
import type { HaEvent } from '@/core/ha-calendar';

type Tab = CalView | 'settings';
const TABS: HubTab<CalView>[] = [
  { id: 'month', label: 'Month', icon: 'calendar-month' },
  { id: 'week', label: 'Week', icon: 'calendar-week' },
  { id: 'day', label: 'Day', icon: 'calendar-today' },
  { id: 'agenda', label: 'Agenda', icon: 'format-list-bulleted' },
];
const longDay = (d: Day) => { const p = parts(d); return `${WEEKDAYS_LONG[weekday(d)]} ${p.day} ${MONTHS[p.month - 1]}`; };

export function CalendarScreen() {
  const t = useTheme();
  const router = useRouter();
  const wide = useWide();
  const { width } = useWindowDimensions();
  const { calendarData, choresData, people, person, today, haEvents } = useApp();
  const { isAdult } = useCalendarActions();
  const actions = useActions();
  const [prefs, changePrefs] = useCalendarPrefs();
  const [tab, setTab] = useState<Tab>('month');
  const [cursor, setCursor] = useState<Day>(today);
  const [sel, setSel] = useState<Day>(today);
  const [only, setOnly] = useState<string | null>(null);
  const [form, setForm] = useState<CalEvent | null | undefined>(undefined);
  const [detail, setDetail] = useState<Occurrence | null>(null);
  const [other, setOther] = useState<HaEvent | null>(null);
  const me = person ? { id: person.id, role: person.role } : null;
  const shownPeople = people.filter(p => p.role !== 'guest');
  const chips = width >= 760;            // room to name events inside the month's days
  const beside = width >= 900 && (prefs.pos === 'right' || prefs.pos === 'left');
  const month = firstOfMonth(cursor);
  const weeks = useMemo(() => monthGrid(month), [month]);

  const forView = (list: Entry[], v: CalView) => (prefs.choreViews.includes(v) ? list : list.filter(e => e.kind !== 'chore'));
  const entries = (d: Day): Entry[] => forPerson(dayEntries(calendarData, choresData, d, me, haEvents), only);
  const monthDays = useMemo(() => Object.fromEntries(weeks.flat().map(d => [d, entries(d)])) as Record<Day, Entry[]>,
    [weeks, calendarData, choresData, haEvents, only, person?.id, person?.role]); // eslint-disable-line react-hooks/exhaustive-deps

  const go = (n: number) => {
    if (tab === 'month') { const m = addMonths(cursor, n); setCursor(m); setSel(m); }
    else setCursor(c => addDays(c, tab === 'week' ? 7 * n : n));
  };
  const goToday = () => { setCursor(today); setSel(today); };
  const openDay = (d: Day) => { setCursor(d); setSel(d); setTab('day'); };
  const title = tab === 'month' ? monthTitle(month) : tab === 'week' ? weekTitle(cursor) : tab === 'day' ? longDay(cursor) : 'Coming up';
  const addOn = tab === 'month' ? sel : cursor;

  const open = (e: Entry) => {
    if (e.kind === 'chore') { router.push('/chores'); return; }
    if (e.kind === 'ha') { setOther(e.ha); return; }
    const ev = calendarData.events.find(x => x.id === e.occ.event_id) ?? null;
    if (isAdult && ev) setForm(ev); else setDetail(e.occ);
  };
  const canDo = (e: Entry) => {
    if (e.kind !== 'chore' || !person) return false;
    if (e.item.status !== 'open' && e.item.status !== 'rejected') return false;
    if (person.role === 'adult') return true;
    return e.chore.assignees.length ? e.chore.assignees.includes(person.id) : person.role === 'child';
  };
  const row = (e: Entry, compact = false) => <CalRow key={entryInfo(e).key} entry={e} people={people} face={prefs.face} compact={compact} onPress={() => open(e)} />;
  const tickRow = (e: Entry, day: Day) => {
    const i = entryInfo(e);
    return (
      <View key={i.key} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <View style={{ flex: 1, minWidth: 0 }}>{row(e)}</View>
        {e.kind === 'chore' && !i.done ? <CheckButton label={`Mark ${i.title} as done`} disabled={!canDo(e)} onPress={() => { void actions.complete(e.chore.id, day); }} /> : null}
      </View>
    );
  };
  const none = (s = 'Nothing planned.') => <Text style={{ color: t.muted, fontSize: 13.5, margin: 8 }}>{s}</Text>;

  // ---- Month ----
  const cell = (d: Day) => {
    const list = forView(monthDays[d] ?? [], 'month');
    const evs = list.filter(e => e.kind !== 'chore');
    const chores = list.length - evs.length;
    const isOther = d.slice(0, 7) !== month.slice(0, 7);
    const on = d === sel, isToday = d === today;
    return (
      <Pressable key={d} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${longDay(d)}, ${list.length} thing${list.length === 1 ? '' : 's'}`}
        onPress={() => setSel(d)} onLongPress={() => openDay(d)}
        style={{ flex: 1, minHeight: chips ? 92 : 54, borderRadius: 12, borderWidth: on ? 2 : 1, borderColor: on ? t.accent : t.border, backgroundColor: t.surface, padding: chips ? 6 : 4, gap: 3, alignItems: chips ? 'stretch' : 'center', opacity: isOther ? 0.45 : 1, overflow: 'hidden' }}>
        <View style={{ width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: isToday ? t.accent : 'transparent', alignSelf: chips ? 'flex-start' : 'center' }}>
          <Text style={{ color: isToday ? t.accentInk : t.text, fontWeight: '800', fontSize: 13 }}>{parts(d).day}</Text>
        </View>
        {chips ? (
          <View style={{ gap: 2 }}>
            {evs.slice(0, 2).map(e => { const i = entryInfo(e); return (
              <View key={i.key} style={{ flexDirection: 'row', borderRadius: 5, overflow: 'hidden', backgroundColor: `${i.colour}3d` }}>
                <View style={{ width: 3, backgroundColor: i.colour }} />
                <Text numberOfLines={1} style={{ flex: 1, color: t.text, fontSize: 11.5, fontWeight: '600', paddingHorizontal: 5, paddingVertical: 1 }}>{i.emoji} {i.title}</Text>
              </View>); })}
            {evs.length > 2 ? <Text style={{ color: t.muted, fontSize: 11, fontWeight: '700', paddingLeft: 4 }}>+{evs.length - 2} more</Text> : null}
            {chores ? <Text numberOfLines={1} style={{ color: t.muted, fontSize: 11.5, borderLeftWidth: 3, borderStyle: 'dashed', borderColor: '#3db6cc', paddingLeft: 5 }}>✅ {chores}</Text> : null}
          </View>
        ) : (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 2, minHeight: 14 }}>
            {evs.slice(0, 2).map(e => { const i = entryInfo(e); return <Text key={i.key} style={{ fontSize: 12, lineHeight: 15, borderBottomWidth: 2, borderBottomColor: i.colour }}>{i.emoji}</Text>; })}
            {chores ? <Text style={{ color: t.muted, fontSize: 10, fontWeight: '800' }}>✓{chores}</Text> : null}
            {evs.length > 2 ? <Text style={{ color: t.muted, fontSize: 10, fontWeight: '800' }}>+{evs.length - 2}</Text> : null}
          </View>
        )}
      </Pressable>
    );
  };

  const dayCard = (
    <View style={{ backgroundColor: t.surface, borderColor: t.border, borderWidth: 1, borderRadius: 20, padding: 12, gap: 8, width: beside ? 320 : undefined, alignSelf: beside ? 'flex-start' : 'stretch' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Text accessibilityRole="header" style={{ flex: 1, color: t.text, fontSize: 15, fontWeight: '800', marginLeft: 4 }}>{longDay(sel)}</Text>
        <Mini label="Day" onPress={() => openDay(sel)} />
        {isAdult ? <Mini icon="plus" ok a11y="Add an event" onPress={() => setForm(null)} /> : null}
      </View>
      {(monthDays[sel] ?? []).length ? <View style={{ gap: 6 }}>{monthDays[sel].map(e => row(e))}</View> : none()}
    </View>
  );

  const month_ = (
    <View style={{ flexDirection: beside ? (prefs.pos === 'left' ? 'row-reverse' : 'row') : prefs.pos === 'top' ? 'column-reverse' : 'column', gap: 12, alignItems: beside ? 'flex-start' : 'stretch' }}>
      <View style={{ flex: beside ? 1 : undefined, gap: 4 }}>
        <View style={{ flexDirection: 'row', gap: 4 }}>
          {WEEKDAYS.map(d => <Text key={d} style={{ flex: 1, textAlign: 'center', color: t.muted, fontSize: 11.5, fontWeight: '800', letterSpacing: 0.6, textTransform: 'uppercase', paddingVertical: 4 }}>{chips ? d : d[0]}</Text>)}
        </View>
        {weeks.map((w, i) => <View key={i} style={{ flexDirection: 'row', gap: 4 }}>{w.map(cell)}</View>)}
      </View>
      {dayCard}
    </View>
  );

  // ---- Week ----
  const days = weekDays(monday(cursor));
  const weekView = (
    <View style={{ flexDirection: chips ? 'row' : 'column', gap: chips ? 8 : 10, alignItems: chips ? 'flex-start' : 'stretch' }}>
      {days.map(d => {
        const list = forView(entries(d), 'week');
        const isToday = d === today;
        return (
          <View key={d} style={{ flex: chips ? 1 : undefined, minWidth: 0, backgroundColor: t.surface, borderRadius: 18, borderWidth: 1, borderColor: isToday ? t.accent : t.border, padding: 8, gap: 6 }}>
            <Pressable accessibilityRole="button" accessibilityLabel={`Open ${longDay(d)}`} onPress={() => openDay(d)} style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8, paddingHorizontal: 4, paddingBottom: 2 }}>
              <Text style={{ color: t.muted, fontWeight: '700' }}>{WEEKDAYS[weekday(d)]}</Text>
              <Text style={{ color: isToday ? t.accent : t.text, fontSize: 20, fontWeight: '800' }}>{parts(d).day}</Text>
            </Pressable>
            {list.length ? list.map(e => row(e, chips)) : none()}
          </View>
        );
      })}
    </View>
  );

  // ---- Day ----
  const dayList = forView(entries(cursor), 'day');
  const isTimed = (e: Entry) => (e.kind === 'event' ? !e.occ.all_day : e.kind === 'ha' ? !e.ha.all_day : !!e.chore.due_time);
  const allDay = dayList.filter(e => e.kind !== 'chore' && !isTimed(e));
  const timed = dayList.filter(isTimed).sort((a, b) => entryInfo(a).time.localeCompare(entryInfo(b).time));
  const jobs = dayList.filter(e => e.kind === 'chore' && !isTimed(e));
  const toDo = dayList.filter(e => e.kind === 'chore' && (e.item.status === 'open' || e.item.status === 'rejected')).length;
  const dayView = (
    <View style={{ maxWidth: 640, width: '100%', alignSelf: 'center' }}>
      {!dayList.length ? (
        <View style={{ alignItems: 'center', paddingVertical: 30, gap: 8 }}>
          <Text style={{ fontSize: 44 }}>🗓️</Text>
          <Text style={{ color: t.muted }}>Nothing planned for this day.</Text>
          {isAdult ? <Primary label="Add something" onPress={() => setForm(null)} /> : null}
        </View>
      ) : null}
      {allDay.length ? <><H3>All day</H3><View style={{ gap: 6 }}>{allDay.map(e => tickRow(e, cursor))}</View></> : null}
      {timed.length ? (
        <>
          <H3>Timetable</H3>
          <View style={{ gap: 8 }}>
            {timed.map(e => (
              <View key={entryInfo(e).key} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text style={{ width: 48, textAlign: 'right', color: t.muted, fontWeight: '800', fontSize: 13.5 }}>{entryInfo(e).time}</Text>
                <View style={{ flex: 1, minWidth: 0 }}>{tickRow(e, cursor)}</View>
              </View>
            ))}
          </View>
        </>
      ) : null}
      {jobs.length ? <><H3 count={toDo ? `${toDo} to do` : undefined}>Chores</H3><View style={{ gap: 6 }}>{jobs.map(e => tickRow(e, cursor))}</View></> : null}
      {!prefs.choreViews.includes('day') && calendarData.settings.show_chores ? <Muted>Chores are switched off for this view. Turn them on under Calendar settings.</Muted> : null}
    </View>
  );

  // ---- Agenda ----
  const agendaDays = useMemo(() => {
    const out: { day: Day; list: Entry[] }[] = [];
    for (let n = 0; n < 45; n++) {
      const d = addDays(today, n);
      const list = forView(entries(d), 'agenda');
      if (list.length) out.push({ day: d, list });
    }
    return out;
  }, [today, calendarData, choresData, haEvents, only, prefs.choreViews, person?.id, person?.role]); // eslint-disable-line react-hooks/exhaustive-deps
  const agendaView = (
    <View style={{ maxWidth: 640, width: '100%', alignSelf: 'center' }}>
      {agendaDays.length ? agendaDays.map(a => (
        <View key={a.day}>
          <H3>{dayLabel(a.day, today)}</H3>
          <View style={{ gap: 6 }}>{a.list.map(e => row(e))}</View>
        </View>
      )) : (
        <View style={{ alignItems: 'center', paddingVertical: 30, gap: 8 }}>
          <Text style={{ fontSize: 44 }}>🗓️</Text>
          <Text style={{ color: t.muted }}>Nothing coming up in the next six weeks.</Text>
        </View>
      )}
    </View>
  );

  const round = (icon: 'chevron-left' | 'chevron-right', label: string, n: number) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={() => go(n)}
      style={({ pressed }) => ({ width: 38, height: 38, borderRadius: 19, borderWidth: 1, borderColor: t.border, backgroundColor: t.surface, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.7 : 1 })}>
      <MaterialCommunityIcons name={icon} size={22} color={t.text} />
    </Pressable>
  );

  return (
    <Screen title="Calendar" back={() => router.back()} max={1100}>
      <HubTabs<CalView> tabs={TABS} value={tab} onChange={setTab} settings />
      <ScrollView key={tab} contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 28, gap: 4 }} keyboardShouldPersistTaps="handled">
        {tab === 'settings' ? <CalendarSettings prefs={prefs} change={changePrefs} /> : (
          <>
            <Text accessibilityRole="header" style={{ color: t.text, fontSize: wide ? 24 : 22, fontWeight: '800', letterSpacing: -0.2, marginTop: 8 }}>{title}</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginVertical: 8 }}>
              {tab !== 'agenda' ? (
                <>
                  {round('chevron-left', 'Previous', -1)}
                  {round('chevron-right', 'Next', 1)}
                  <Pressable accessibilityRole="button" onPress={goToday} style={{ borderWidth: 1, borderColor: t.border, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 7 }}>
                    <Text style={{ color: t.muted, fontWeight: '700', fontSize: 13 }}>Today</Text>
                  </Pressable>
                </>
              ) : null}
              <View style={{ flex: 1 }} />
              {isAdult ? (
                <Pressable accessibilityRole="button" accessibilityLabel="Add an event" onPress={() => { setSel(addOn); setForm(null); }}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: t.accent, borderRadius: 999, paddingHorizontal: width < 420 ? 11 : 16, paddingVertical: 9 }}>
                  <MaterialCommunityIcons name="plus" size={20} color={t.accentInk} />
                  {width >= 420 ? <Text style={{ color: t.accentInk, fontWeight: '800' }}>Add</Text> : null}
                </Pressable>
              ) : null}
            </View>
            {shownPeople.length > 1 ? <PersonChips people={shownPeople} value={only} onChange={setOnly} /> : null}
            <View style={{ marginTop: 6 }}>
              {tab === 'month' ? month_ : tab === 'week' ? weekView : tab === 'day' ? dayView : agendaView}
            </View>
          </>
        )}
      </ScrollView>
      <HaDetail event={other} onClose={() => setOther(null)} />
      <EventForm event={form} day={addOn} onClose={() => setForm(undefined)} />
      <EventDetail occ={detail} onClose={() => setDetail(null)} />
    </Screen>
  );
}
