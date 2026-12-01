import { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Body, Button, Card, Faces, Screen, Segmented, Title, Toggle } from '@/components/ui';
import { WhoButton, WhoSheet } from '@/components/who-sheet';
import type { CalEvent, Occurrence } from '@/core/calendar-logic';
import { CATEGORY_COLOURS, WEEKDAYS, addMonths, agenda, dayEntries, monthGrid, monthMarks, monthTitle, spanText, timeText, type Entry } from '@/core/calendar-view';
import { dayLabel } from '@/core/chores-view';
import { firstOfMonth, parts } from '@/core/dates';
import { useApp } from '@/data/app-context';
import { useTheme } from '@/theme/theme';
import { useCalendarActions } from './actions';
import { EventDetail, EventForm } from './forms';
import { HaCalendarsCard, HaDetail, haKey } from './other';
import { HA_COLOUR, type HaEvent } from '@/core/ha-calendar';

type View_ = 'month' | 'agenda';

export function CalendarScreen() {
  const t = useTheme();
  const router = useRouter();
  const { calendarData, choresData, people, person, today, haEvents } = useApp();
  const [other, setOther] = useState<HaEvent | null>(null);
  const { isAdult, setShowChores } = useCalendarActions();
  const [view, setView] = useState<View_>('month');
  const [selected, setSelected] = useState(today);
  const [month, setMonth] = useState(firstOfMonth(today));
  const [form, setForm] = useState<CalEvent | null | undefined>(undefined);
  const [detail, setDetail] = useState<Occurrence | null>(null);
  const [who, setWho] = useState(false);
  const me = person ? { id: person.id, role: person.role } : null;

  const weeks = useMemo(() => monthGrid(month), [month]);
  const marks = useMemo(() => monthMarks(calendarData, choresData, weeks, me, haEvents), [calendarData, choresData, weeks, haEvents, person?.id, person?.role]);
  const entries = useMemo(() => dayEntries(calendarData, choresData, selected, me, haEvents), [calendarData, choresData, selected, haEvents, person?.id, person?.role]);
  const upcoming = useMemo(() => agenda(calendarData, today, 60, me, haEvents), [calendarData, today, haEvents, person?.id, person?.role]);
  const inMonth = (d: string) => d.slice(0, 7) === month.slice(0, 7);
  const go = (n: number) => setMonth(m => addMonths(m, n));
  const jumpToday = () => { setMonth(firstOfMonth(today)); setSelected(today); };

  const open = (e: Entry) => {
    if (e.kind !== 'event') return;
    const ev = calendarData.events.find(x => x.id === e.occ.event_id) ?? null;
    if (isAdult && ev) setForm(ev); else setDetail(e.occ);
  };

  const row = (e: Entry, i: number, showDay?: boolean) => {
    if (e.kind === 'chore') {
      const done = e.item.status === 'approved' || e.item.status === 'done';
      return (
        <View key={`c${e.chore.id}${i}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, opacity: 0.85 }}>
          <View style={{ width: 5, alignSelf: 'stretch', borderRadius: 3, backgroundColor: t.border }} />
          <View style={{ flex: 1 }}>
            <Text style={{ color: t.text, fontSize: 15, fontWeight: '700', textDecorationLine: done ? 'line-through' : 'none' }}>{e.chore.emoji} {e.chore.name}</Text>
            <Text style={{ color: t.muted, fontSize: 12 }}>Chore{e.chore.due_time ? ` · by ${e.chore.due_time}` : ''}{done ? ' · done' : ''}</Text>
          </View>
        </View>
      );
    }
    if (e.kind === 'ha') {
      const h = e.ha;
      return (
        <Pressable key={haKey(h)} onPress={() => setOther(h)} accessibilityRole="button" accessibilityLabel={`Open ${h.title}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 }}>
          <View style={{ width: 5, alignSelf: 'stretch', borderRadius: 3, backgroundColor: HA_COLOUR }} />
          <View style={{ flex: 1 }}>
            <Text style={{ color: t.text, fontSize: 16, fontWeight: '700' }}>🗓️ {h.title}</Text>
            <Text style={{ color: t.muted, fontSize: 12 }}>{[showDay ? dayLabel(h.date, today) : null, timeText(h), h.name].filter(Boolean).join(' · ')}</Text>
          </View>
        </Pressable>
      );
    }
    const o = e.occ;
    const faces = people.filter(p => o.people.includes(p.id));
    const sub = [showDay ? dayLabel(o.occurs, today) : null, timeText(o), spanText(o), o.location].filter(Boolean).join(' · ');
    return (
      <Pressable key={`${o.event_id}${o.occurs}`} onPress={() => open(e)} accessibilityRole="button" accessibilityLabel={`${isAdult ? 'Change' : 'Open'} ${o.title}`}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 }}>
        <View style={{ width: 5, alignSelf: 'stretch', borderRadius: 3, backgroundColor: CATEGORY_COLOURS[o.category] }} />
        <View style={{ flex: 1 }}>
          <Text style={{ color: t.text, fontSize: 16, fontWeight: '700' }}>{o.emoji} {o.title}</Text>
          {sub ? <Text style={{ color: t.muted, fontSize: 12 }}>{sub}</Text> : null}
        </View>
        {faces.length ? <Faces people={faces} /> : null}
      </Pressable>
    );
  };

  return (
    <Screen title="Calendar" back={() => router.back()} right={<WhoButton onPress={() => setWho(true)} />}>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 28 }} keyboardShouldPersistTaps="handled">
        <Segmented<View_> value={view} onChange={setView} options={[{ id: 'month', label: 'Month' }, { id: 'agenda', label: 'Coming up' }]} />

        {view === 'month' ? (
          <>
            <Card style={{ gap: 8 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Button kind="quiet" label="‹" onPress={() => go(-1)} style={{ paddingHorizontal: 16, paddingVertical: 6 }} />
                <Text accessibilityRole="header" style={{ flex: 1, textAlign: 'center', color: t.text, fontWeight: '800', fontSize: 17 }}>{monthTitle(month)}</Text>
                <Button kind="quiet" label="›" onPress={() => go(1)} style={{ paddingHorizontal: 16, paddingVertical: 6 }} />
              </View>
              <View style={{ flexDirection: 'row' }}>
                {WEEKDAYS.map(d => <Text key={d} style={{ flex: 1, textAlign: 'center', color: t.muted, fontSize: 11, fontWeight: '700' }}>{d}</Text>)}
              </View>
              {weeks.map((w, wi) => (
                <View key={wi} style={{ flexDirection: 'row' }}>
                  {w.map(d => {
                    const m = marks[d];
                    const on = d === selected, isToday = d === today;
                    return (
                      <Pressable key={d} accessibilityRole="button" accessibilityState={{ selected: on }}
                        accessibilityLabel={`${parts(d).day} ${monthTitle(d)}${m ? `, ${m.events} event${m.events === 1 ? '' : 's'}${m.chores ? `, ${m.chores} chore${m.chores === 1 ? '' : 's'}` : ''}` : ''}`}
                        onPress={() => { setSelected(d); if (!inMonth(d)) setMonth(firstOfMonth(d)); }}
                        style={{ flex: 1, alignItems: 'center', paddingVertical: 4 }}>
                        <View style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? t.accent : 'transparent', borderWidth: isToday && !on ? 2 : 0, borderColor: t.accent }}>
                          <Text style={{ color: on ? t.accentInk : t.text, fontWeight: isToday || on ? '800' : '600', opacity: inMonth(d) ? 1 : 0.35 }}>{parts(d).day}</Text>
                        </View>
                        <View style={{ flexDirection: 'row', gap: 3, height: 7, marginTop: 2, alignItems: 'center' }}>
                          {(m?.colours ?? []).map(c => <View key={c} style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: c }} />)}
                          {m?.chores && !m.colours.length ? <View style={{ width: 6, height: 6, borderRadius: 3, borderWidth: 1, borderColor: t.muted }} /> : null}
                        </View>
                      </Pressable>
                    );
                  })}
                </View>
              ))}
              <Button kind="quiet" label="Today" onPress={jumpToday} style={{ paddingVertical: 8 }} />
            </Card>

            <Card style={{ gap: 4 }}>
              <Title>{dayLabel(selected, today)}</Title>
              {entries.length ? entries.map((e, i) => row(e, i)) : <Body muted>Nothing on this day.</Body>}
              {isAdult ? <View style={{ marginTop: 8 }}><Button label="Add an event" onPress={() => setForm(null)} /></View> : null}
            </Card>
          </>
        ) : (
          <>
            {upcoming.length ? upcoming.map(a => (
              <Card key={a.day} style={{ gap: 2 }}>
                <Title>{dayLabel(a.day, today)}</Title>
                {a.entries.map((e, i) => row(e, i))}
              </Card>
            )) : (
              <Card style={{ gap: 6 }}><Title>Nothing coming up</Title><Body muted>The next two months are clear.</Body></Card>
            )}
            {isAdult ? <Button label="Add an event" onPress={() => { setSelected(today); setForm(null); }} /> : null}
          </>
        )}

        {isAdult ? (
          <Card>
            <Toggle label="Show chores on the calendar" hint="Chores due each day appear under the events" value={calendarData.settings.show_chores} onChange={setShowChores} />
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
