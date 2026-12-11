import { useCallback, useEffect, useState } from 'react';
import { DEFAULT_MEALS_PREFS, parseMealsPrefs, type MealsPrefs } from '@/core/meals-look';
import { getSetting, setSetting } from '@/core/settings';
import { useApp } from '@/data/app-context';

const KEY = 'meals_view';
const RECENT = 'recent_recipes';

/** How this phone likes Meals (list or tiles, favourites on top, how many recent…), kept in the app's settings. */
export function useMealsPrefs(): [MealsPrefs, (patch: Partial<MealsPrefs>) => void] {
  const { db } = useApp();
  const [prefs, setPrefs] = useState<MealsPrefs>(DEFAULT_MEALS_PREFS);
  useEffect(() => {
    void getSetting(db, KEY).then(raw => { try { setPrefs(parseMealsPrefs(raw ? JSON.parse(raw) : null)); } catch { /* keep the defaults */ } });
  }, [db]);
  const change = useCallback((patch: Partial<MealsPrefs>) => setPrefs(old => {
    const next = { ...old, ...patch };
    void setSetting(db, KEY, JSON.stringify(next)).catch(() => undefined);
    return next;
  }), [db]);
  return [prefs, change];
}

/** The recipes opened lately, newest first (for the Recent filter). */
export function useRecentRecipes(): [string[], (id: string) => void] {
  const { db } = useApp();
  const [ids, setIds] = useState<string[]>([]);
  useEffect(() => {
    void getSetting(db, RECENT).then(raw => { try { const v = JSON.parse(raw ?? '[]'); if (Array.isArray(v)) setIds(v.filter(x => typeof x === 'string')); } catch { /* none yet */ } });
  }, [db]);
  const seen = useCallback((id: string) => setIds(old => {
    const next = [id, ...old.filter(x => x !== id)].slice(0, 50);
    void setSetting(db, RECENT, JSON.stringify(next)).catch(() => undefined);
    return next;
  }), [db]);
  return [ids, seen];
}
