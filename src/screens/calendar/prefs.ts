import { useCallback, useEffect, useState } from 'react';
import { getSetting, setSetting } from '@/core/settings';
import { useApp } from '@/data/app-context';

export type CalView = 'month' | 'week' | 'day' | 'agenda';
export type CalendarPrefs = {
  /** Where the chosen day's card sits next to the month. */
  pos: 'right' | 'left' | 'bottom' | 'top';
  /** Which side of each row the faces are on. */
  face: 'left' | 'right';
  /** The views that also show chores (just on this phone). */
  choreViews: CalView[];
};
export const DEFAULT_CALENDAR_PREFS: CalendarPrefs = { pos: 'right', face: 'left', choreViews: ['day', 'week', 'agenda', 'month'] };

const KEY = 'calendar_view';
const VIEWS: CalView[] = ['month', 'week', 'day', 'agenda'];

export function parseCalendarPrefs(raw: unknown): CalendarPrefs {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    pos: o.pos === 'left' || o.pos === 'bottom' || o.pos === 'top' ? o.pos : 'right',
    face: o.face === 'right' ? 'right' : 'left',
    choreViews: Array.isArray(o.choreViews) ? VIEWS.filter(v => (o.choreViews as unknown[]).includes(v)) : DEFAULT_CALENDAR_PREFS.choreViews,
  };
}

/** How this phone likes the calendar, kept in the app's settings (the hub keeps the same three choices in the browser). */
export function useCalendarPrefs(): [CalendarPrefs, (patch: Partial<CalendarPrefs>) => void] {
  const { db } = useApp();
  const [prefs, setPrefs] = useState<CalendarPrefs>(DEFAULT_CALENDAR_PREFS);
  useEffect(() => {
    void getSetting(db, KEY).then(raw => { try { setPrefs(parseCalendarPrefs(raw ? JSON.parse(raw) : null)); } catch { /* keep the defaults */ } });
  }, [db]);
  const change = useCallback((patch: Partial<CalendarPrefs>) => setPrefs(old => {
    const next = { ...old, ...patch };
    void setSetting(db, KEY, JSON.stringify(next)).catch(() => undefined);
    return next;
  }), [db]);
  return [prefs, change];
}
