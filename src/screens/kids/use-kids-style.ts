import { useCallback, useEffect, useState } from 'react';
import { getSetting, setSetting } from '@/core/settings';
import { useApp } from '@/data/app-context';
import { isKidsStyle, type KidsStyle } from './index';

/** Which look the kids' screen has (remembered on this device). */
export function useKidsStyle(): [KidsStyle, (s: KidsStyle) => void] {
  const { db } = useApp();
  const [style, setStyle] = useState<KidsStyle>('galaxy');
  useEffect(() => { getSetting(db, 'kids_style').then(v => { if (isKidsStyle(v)) setStyle(v); }); }, [db]);
  const change = useCallback((s: KidsStyle) => { setStyle(s); setSetting(db, 'kids_style', s); }, [db]);
  return [style, change];
}
