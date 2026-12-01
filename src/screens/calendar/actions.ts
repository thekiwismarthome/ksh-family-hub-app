import { Alert } from 'react-native';
import * as C from '@/core/calendar-logic';
import { useApp } from '@/data/app-context';

/** Run a calendar rule against the saved calendar, and say so plainly if it is not allowed. Only adults change the calendar. */
export function useCalendarActions() {
  const { calendar, calendarData, person, today } = useApp();
  const isAdult = person?.role === 'adult';

  async function act<T>(fn: (data: C.CalendarData) => T): Promise<T | null> {
    if (!isAdult) { Alert.alert('Only a grown-up can change the calendar'); return null; }
    try {
      return await calendar.mutate(fn);
    } catch (e) {
      Alert.alert('That did not work', e instanceof C.CalendarError ? e.message : 'Something went wrong. Please try again.');
      return null;
    }
  }

  return {
    act, isAdult, data: calendarData, today,
    add: (raw: Record<string, unknown>) => act(d => C.addEvent(d, raw)),
    update: (id: string, raw: Record<string, unknown>) => act(d => C.updateEvent(d, id, raw)),
    remove: (id: string) => act(d => C.deleteEvent(d, id)),
    setShowChores: (on: boolean) => act(d => { d.settings = C.cleanSettings({ show_chores: on }, d.settings); }),
    setCalendars: (ids: string[]) => act(d => { d.settings = C.cleanSettings({ ha_calendars: ids }, d.settings); }),
  };
}
