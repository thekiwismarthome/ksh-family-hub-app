import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { Avatar, Body, Button, Card, Chip, Faces, Screen, Segmented, Title, Toggle } from '@/components/ui';
import { WhoButton, WhoSheet } from '@/components/who-sheet';
import type { CalEvent, Occurrence } from '@/core/calendar-logic';
import { CATEGORY_COLOURS, WEEKDAYS, addMonths, agenda, dayEntries, forPerson, monthGrid, monthTitle, spanText, timeText, weekTitle, type Entry } from '@/core/calendar-view';
import { dayLabel, weekDays } from '@/core/chores-view';
import { addDays, firstOfMonth, monday, parts, type Day } from '@/core/dates';
import { displayName } from '@/core/people';
import { useApp } from '@/data/app-context';
import { useTheme } from '@/theme/theme';
import { useCalendarActions } from './actions';
import { EventDetail, EventForm } from './forms';
import { HaCalendarsCard, HaDetail, haKey } from './other';
import { HA_COLOUR, type HaEvent } from '@/core/ha-calendar';

type Mode = 'month' | 'week' | 'day' | 'agenda';

/** The tablet calendar: month, week, day and agenda, like the hub's calendar in Home Assistant. */
export function WideCalendar() {
  const t = useTheme();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const { calendarData, choresData, people, person, today, haEvents } = useApp();
  const [other, setOther] = useState<HaEvent | null>(null);
  const { isAdult, setShowChores } = useCalendarActions();
  const [mode, setMode] = useState<Mode>('month');
  const [selected, setSelected] = useState(today);
  const [only, setOnly] = useState<string | null>(null);
  const [form, setForm] = useState<CalEvent | null | undefined>(undefined);
  const [detail, setDetail] = useState<Occurrence | null>(null);
  const [who, setWho] = useState(false);
  const me = person ? { id: person.id, role: person.role } : null;
  const beside = width >= 1000; // room for the chosen day next to the month

  const month = firstOfMonth(selected);
  const weeks = useMemo(() => monthGrid(month), [month]);
  const shown = useMemo<Day[]>(() => (mode === 'month' ? weeks.flat() : mode === 'week' ? weekDays(monday(selected)) : [selected]), [mode, weeks, selected]);
  const byDay = useMemo(() => Object.fromEntries(shown.concat(selected).map(d => [d, forPerson(dayEntries(calendarData, choresData, d, me, haEvents), only)])) as Record<Day, Entry[]>,
    [shown, selected, calendarData, choresData, haEvents, only, person?.id, person?.role]);
  const upcoming = useMemo(() => (mode === 'agenda' ? agenda(calendarData, today, 60, me, haEvents).map(a => ({ ...a, entries: forPerson(a.entries, only) })).filter(a => a.entries.length) : []),
    [mode, calendarData, today, haEvents, only, person?.id, person?.role]);

  const move = (n: number) => setSelected(d => (mode === 'month' ? addMonths(d, n) : addDays(d, n * (mode === 'week' ? 7 : 1))));
  const title = mode === 'month' ? monthTitle(month) : mode === 'week' ? weekTitle(selected) : mode === 'day' ? dayLabel(selected, today) : 'Coming up';

  const open = (e: Entry) => {
    if (e.kind === 'chore') { router.push('/chores'); return; }
    if (e.kind === 'ha') { setOther(e.ha); return; }
    const ev = calendarData.events.find(x => x.id === e.occ.event_id) ?? null;
    if (isAdult && ev) setForm(ev); else setDetail(e.occ);
  };
  const colourOf = (e: Entry) => (e.kind === 'event' ? CATEGORY_COLOURS[e.occ.category] : e.kind === 'ha' ? HA_COLOUR : t.accent);
  const keyOf = (e: Entry, i: number) => (e.kind === 'event' ? `${e.occ.event_id}${e.occ.occurs}` : e.kind === 'ha' ? haKey(e.ha) : `c${e.chore.id}${i}`);
  const nameOf = (e: Entry) => (e.kind === 'event' ? `${e.occ.emoji} ${e.occ.title}` : e.kind === 'ha' ? `🗓️ ${e.ha.title}` : `${e.chore.emoji} ${e.chore.name}`);
  const doneChore = (e: Entry) => e.kind === 'chore' && (e.item.status === 'approved' || e.item.status === 'done');

  /** An entry in full: colour bar, who, what and when. */
  const row = (e: Entry, i: number) => {
    const whose = e.kind === 'event' ? e.occ.people : e.kind === 'chore' ? e.chore.assignees : [];
    const faces = people.filter(p => whose.includes(p.id));
    const name = nameOf(e);
    const sub = e.kind === 'event' ? [timeText(e.occ), spanText(e.occ), e.occ.location].filter(Boolean).join(' · ')
      : e.kind === 'ha' ? [timeText(e.ha), e.ha.name, e.ha.location].filter(Boolean).join(' · ') : `${e.chore.due_time ? `by ${e.chore.due_time}` : 'All day'} · chore`;
    return (
      <Pressable key={keyOf(e, i)} accessibilityRole="button" accessibilityLabel={name} onPress={() => open(e)}
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: 16, borderWidth: 1, borderColor: t.border, borderStyle: e.kind === 'chore' ? 'dashed' : 'solid', backgroundColor: e.kind === 'chore' ? 'transparent' : t.surface2, opacity: pressed ? 0.7 : 1 })}>
        <View style={{ width: 5, alignSelf: 'stretch', borderRadius: 3, backgroundColor: colourOf(e) }} />
        {faces.length ? <Faces people={faces} size={28} /> : null}
        <View style={{ flex: 1 }}>
          <Text style={{ color: t.text, fontSize: 14.5, fontWeight: '700', textDecorationLine: doneChore(e) ? 'line-through' : 'none', opacity: doneChore(e) ? 0.6 : 1 }}>{name}</Text>
          <Text style={{ color: t.muted, fontSize: 12 }}>{sub}</Text>
        </View>
        {doneChore(e) ? <Text style={{ color: t.accent, fontWeight: '800' }}>✓</Text> : null}
      </Pressable>
    );
  };

  /** A small label inside a day: events by name; chores counted together, or named when there is room. */
  const chips = (day: Day, max: number, named: boolean) => {
    const events = byDay[day]?.filter(e => e.kind !== 'chore') ?? [];
    const jobs = named ? byDay[day]?.filter(e => e.kind === 'chore') ?? [] : [];
    const chores = named ? 0 : (byDay[day]?.length ?? 0) - events.length;
    return (
      <>
        {events.slice(0, max).map((e, i) => {
          const timed = e.kind === 'event' ? e.occ : e.kind === 'ha' ? e.ha : null;
          return (
            <View key={keyOf(e, i)} style={{ flexDirection: 'row', borderRadius: 6, overflow: 'hidden', backgroundColor: t.surface2 }}>
              <View style={{ width: 3, backgroundColor: colourOf(e) }} />
              <View style={{ flex: 1, paddingHorizontal: 4, paddingVertical: 1 }}>
                <Text numberOfLines={named ? 2 : 1} style={{ color: t.text, fontSize: 11, fontWeight: '600' }}>{nameOf(e)}</Text>
                {named && timed && !timed.all_day ? <Text style={{ color: t.muted, fontSize: 10.5 }}>{timeText(timed)}</Text> : null}
              </View>
            </View>
          );
        })}
        {events.length > max ? <Text style={{ color: t.muted, fontSize: 10.5, fontWeight: '700' }}>+{events.length - max} more</Text> : null}
        {chores ? <Text style={{ color: t.muted, fontSize: 11 }}>✅ {chores}</Text> : null}
      </>
    );
  };

  const dayPanel = (
    <Card style={{ gap: 8, padding: 14, width: beside && mode === 'month' ? 310 : undefined, alignSelf: beside && mode === 'month' ? 'flex-start' : 'stretch' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Text accessibilityRole="header" style={{ flex: 1, color: t.text, fontSize: 15, fontWeight: '800' }}>{dayLabel(selected, today)}</Text>
        <Button kind="quiet" label="Day" onPress={() => setMode('day')} style={{ paddingVertical: 5, paddingHorizontal: 14 }} />
        {isAdult ? <Button label="+" onPress={() => setForm(null)} style={{ paddingVertical: 5, paddingHorizontal: 16 }} /> : null}
      </View>
      {byDay[selected]?.length ? byDay[selected].map(row) : <Body muted>Nothing on this day.</Body>}
    </Card>
  );

  const cell = (d: Day, tall: boolean) => {
    const inMonth = d.slice(0, 7) === month.slice(0, 7);
    const on = d === selected, isToday = d === today;
    const count = byDay[d]?.length ?? 0;
    return (
      <Pressable key={d} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${parts(d).day} ${monthTitle(d)}, ${count} item${count === 1 ? '' : 's'}`}
        onPress={() => setSelected(d)}
        style={{ flex: 1, minHeight: tall ? 320 : 94, gap: 3, padding: 5, borderRadius: 12, borderWidth: on ? 2 : 1, borderColor: on ? t.accent : t.border, backgroundColor: t.surface, opacity: mode === 'month' && !inMonth ? 0.45 : 1 }}>
        <View style={{ width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: isToday ? t.accent : 'transparent' }}>
          <Text style={{ color: isToday ? t.accentInk : t.text, fontWeight: '800', fontSize: 13 }}>{parts(d).day}</Text>
        </View>
        {chips(d, tall ? 8 : 2, tall)}
      </Pressable>
    );
  };

  return (
    <Screen title="Calendar" back={() => router.back()} right={<WhoButton onPress={() => setWho(true)} />} max={1180}>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 14, paddingTop: 4, gap: 12, paddingBottom: 28 }}>
        <Segmented<Mode> value={mode} onChange={setMode} options={[
          { id: 'month', label: 'Month', icon: 'calendar-month' }, { id: 'week', label: 'Week', icon: 'calendar-week' },
          { id: 'day', label: 'Day', icon: 'calendar-today' }, { id: 'agenda', label: 'Agenda', icon: 'format-list-bulleted' }]} />

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text accessibilityRole="header" style={{ color: t.text, fontSize: 24, fontWeight: '800', marginRight: 6 }}>{title}</Text>
          {mode !== 'agenda' ? (
            <>
              <Button kind="quiet" label="‹" onPress={() => move(-1)} style={{ paddingHorizontal: 16, paddingVertical: 6 }} />
              <Button kind="quiet" label="›" onPress={() => move(1)} style={{ paddingHorizontal: 16, paddingVertical: 6 }} />
              <Button kind="quiet" label="Today" onPress={() => setSelected(today)} style={{ paddingVertical: 8, paddingHorizontal: 16 }} />
            </>
          ) : null}
          <View style={{ flex: 1 }} />
          {isAdult ? <Button label="+ Add" onPress={() => setForm(null)} style={{ paddingVertical: 10 }} /> : null}
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          <Chip label="Everyone" on={!only} onPress={() => setOnly(null)} />
          {people.filter(p => p.role !== 'guest').map(p => <Chip key={p.id} label={displayName(p)} person={p} on={only === p.id} color={p.color} onPress={() => setOnly(p.id)} />)}
        </ScrollView>

        {mode === 'month' ? (
          <View style={{ flexDirection: beside ? 'row' : 'column', gap: 12 }}>
            <View style={{ flex: beside ? 1 : undefined, gap: 4 }}>
              <View style={{ flexDirection: 'row', gap: 4 }}>
                {WEEKDAYS.map(d => <Text key={d} style={{ flex: 1, textAlign: 'center', color: t.muted, fontSize: 11, fontWeight: '800', textTransform: 'uppercase' }}>{d}</Text>)}
              </View>
              {weeks.map((w, i) => <View key={i} style={{ flexDirection: 'row', gap: 4 }}>{w.map(d => cell(d, false))}</View>)}
            </View>
            {dayPanel}
          </View>
        ) : null}

        {mode === 'week' ? (
          <>
            <View style={{ flexDirection: 'row', gap: 4 }}>
              {shown.map((d, i) => (
                <View key={d} style={{ flex: 1, gap: 4 }}>
                  <Text style={{ textAlign: 'center', color: t.muted, fontSize: 11, fontWeight: '800', textTransform: 'uppercase' }}>{WEEKDAYS[i]}</Text>
                  <View style={{ flexDirection: 'row' }}>{cell(d, true)}</View>
                </View>
              ))}
            </View>
            {dayPanel}
          </>
        ) : null}

        {mode === 'day' ? (
          <Card style={{ gap: 8 }}>
            {byDay[selected]?.length ? byDay[selected].map(row) : <Body muted>Nothing on this day.</Body>}
          </Card>
        ) : null}

        {mode === 'agenda' ? (upcoming.length ? upcoming.map(a => (
          <Card key={a.day} style={{ gap: 8 }}>
            <Title>{dayLabel(a.day, today)}</Title>
            {a.entries.map(row)}
          </Card>
        )) : <Card style={{ gap: 6 }}><Title>Nothing coming up</Title><Body muted>The next two months are clear.</Body></Card>) : null}

        {only ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Avatar person={people.find(p => p.id === only) ?? { emoji: '🙂', color: t.surface2 }} size={24} />
            <Body muted style={{ fontSize: 12 }}>Showing one person's things, and those for everyone.</Body>
          </View>
        ) : null}
        {isAdult ? (
          <Card>
            <Toggle label="Show chores on the calendar" hint="Chores due each day appear with the events" value={calendarData.settings.show_chores} onChange={setShowChores} />
          </Card>
        ) : null}
        <HaCalendarsCard />
      </ScrollView>
      <HaDetail event={other} onClose={() => setOther(null)} />
      <EventForm event={form} day={selected} onClose={() => setForm(undefined)} />
      <EventDetail occ={detail} onClose={() => setDetail(null)} />
      <WhoSheet visible={who} onClose={() => setWho(false)} />
    </Screen>
  );
}
