import { useCallback, useEffect, useState } from 'react';
import { getSetting, setSetting } from '@/core/settings';
import { DEFAULT_PREFS, parsePrefs, type ShoppingPrefs } from '@/core/shopping-look';
import { useApp } from '@/data/app-context';

const KEY = 'shopping_view';

/** How this phone likes its shopping list (grid or list, sort, prices…), kept in the app's settings. */
export function useShoppingPrefs(): [ShoppingPrefs, (patch: Partial<ShoppingPrefs>) => void] {
  const { db } = useApp();
  const [prefs, setPrefs] = useState<ShoppingPrefs>(DEFAULT_PREFS);
  useEffect(() => { void getSetting(db, KEY).then(raw => setPrefs(parsePrefs(raw))); }, [db]);
  const change = useCallback((patch: Partial<ShoppingPrefs>) => setPrefs(old => {
    const next = { ...old, ...patch };
    void setSetting(db, KEY, JSON.stringify(next)).catch(() => undefined);
    return next;
  }), [db]);
  return [prefs, change];
}
