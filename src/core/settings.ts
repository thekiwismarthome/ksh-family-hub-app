import type { Db } from './db.ts';

export type Mode = 'system' | 'light' | 'dark';
/** `region` picks the product catalogue (NZ, AU, GB ...). Empty means "use the phone's region". */
export type Settings = { theme: string; mode: Mode; region: string };
export const DEFAULT_SETTINGS: Settings = { theme: 'fintech', mode: 'system', region: '' };

export async function getSetting(db: Db, key: string): Promise<string | null> {
  return (await db.first<{ value: string }>('SELECT value FROM settings WHERE key = ?', [key]))?.value ?? null;
}

export async function setSetting(db: Db, key: string, value: string): Promise<void> {
  await db.run('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', [key, value]);
}

export async function loadSettings(db: Db): Promise<Settings> {
  const theme = await getSetting(db, 'theme');
  const mode = await getSetting(db, 'mode');
  const region = await getSetting(db, 'region');
  return {
    theme: theme ?? DEFAULT_SETTINGS.theme,
    region: region ?? DEFAULT_SETTINGS.region,
    mode: mode === 'light' || mode === 'dark' || mode === 'system' ? mode : DEFAULT_SETTINGS.mode,
  };
}
