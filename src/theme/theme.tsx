import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';
import { DEFAULT_THEME, PALETTES, type Palette, type Tokens } from './palettes.generated';
import type { Mode } from '@/core/settings';

export type Theme = Tokens & { id: string; dark: boolean };

export const paletteById = (id: string): Palette => PALETTES.find(p => p.id === id) ?? PALETTES.find(p => p.id === DEFAULT_THEME)!;

/** The colours for a theme in light or dark. 'system' follows the phone. */
export function resolveTheme(id: string, mode: Mode, systemDark: boolean): Theme {
  const dark = mode === 'dark' || (mode === 'system' && systemDark);
  const p = paletteById(id);
  return { ...(dark ? p.dark : p.light), id: p.id, dark };
}

const ThemeCtx = createContext<Theme>(resolveTheme(DEFAULT_THEME, 'dark', true));

export function ThemeProvider({ themeId, mode, children }: { themeId: string; mode: Mode; children: ReactNode }) {
  const scheme = useColorScheme();
  const theme = useMemo(() => resolveTheme(themeId, mode, scheme !== 'light'), [themeId, mode, scheme]);
  return <ThemeCtx.Provider value={theme}>{children}</ThemeCtx.Provider>;
}

export const useTheme = () => useContext(ThemeCtx);
