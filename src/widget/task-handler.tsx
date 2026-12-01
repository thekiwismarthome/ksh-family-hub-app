// What the widget does when the home screen asks it to draw or is tapped. It runs without the app open, so it reads the
// phone's saved documents itself.
import type { WidgetTaskHandlerProps } from 'react-native-android-widget';
import { emptyCalendar, type CalendarData } from '@/core/calendar-logic';
import { emptyData, type ChoresData } from '@/core/chores-logic';
import { localToday } from '@/core/dates';
import { HA_EVENTS_KEY, parseEventCache } from '@/core/ha-calendar';
import { getSetting } from '@/core/settings';
import { todaySummary } from '@/core/widget-summary';
import { openExpoDb } from '@/data/expo-db';
import { todayWidget } from './today-widget';

export const WIDGET_NAME = 'Today';

async function loadToday() {
  const db = await openExpoDb();
  const read = async <T,>(name: string, empty: () => T): Promise<T> => {
    const row = await db.first<{ json: string }>('SELECT json FROM docs WHERE name = ?', [name]);
    return { ...empty(), ...(row ? JSON.parse(row.json) : {}) };
  };
  const [calendar, chores] = await Promise.all([read<CalendarData>('calendar', emptyCalendar), read<ChoresData>('chores', emptyData)]);
  const others = parseEventCache(await getSetting(db, HA_EVENTS_KEY)).events;
  return todaySummary(calendar, chores, localToday(), 5, others);
}

export async function widgetTaskHandler(props: WidgetTaskHandlerProps): Promise<void> {
  if (props.widgetAction === 'WIDGET_DELETED') return;
  try { props.renderWidget(todayWidget(await loadToday())); }
  catch { props.renderWidget(todayWidget({ heading: '', summary: 'Open the app to see today', rows: [], more: 0 })); }
}
