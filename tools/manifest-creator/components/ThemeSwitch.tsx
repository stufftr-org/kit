'use client';

/**
 * The page's theme in the header: `<str-theme-editor mode="compact">` (auto, light, dark;
 * Customize opens the full editor). It edits the same theme as the Theme panel (one state, in
 * the page), puts it on the page and keeps it in this browser (`keep="local"`).
 */

import { LOCAL_KEEP_PREFIX, LOCAL_KEEPER, readKept } from '@stufftr/local';
import { type ColorScheme, parseColorScheme, type StrTheme } from '@stufftr/ui';
import { useDefined } from '../lib/useDefined';

/** The key the creator's theme is kept under */
export const THEME_KEY = 'manifest-creator:theme';
/** Before the theme: only light, dark or the system's was kept, under this name */
const OLD_SCHEME_KEY = 'manifest-creator:color-scheme';

/** Light or dark as the system has it, until the user picks */
export const DEFAULT_THEME: StrTheme = { scheme: 'auto' };

/** The light or dark kept before the theme was: moved once into the kept theme */
function moveColorScheme(): void {
  try {
    const old = localStorage.getItem(OLD_SCHEME_KEY);
    if (old === null) return;
    const key = LOCAL_KEEP_PREFIX + THEME_KEY;
    const scheme = old === 'light' || old === 'dark' ? old : 'auto';
    if (localStorage.getItem(key) === null) localStorage.setItem(key, JSON.stringify({ scheme }));
    localStorage.removeItem(OLD_SCHEME_KEY);
  } catch {
    // Private mode: nothing kept to move
  }
}

if (typeof window !== 'undefined') moveColorScheme();

/** The kept theme's light or dark, for the sign-in widget (a frame the `dark` class doesn't reach) */
export async function keptColorScheme(): Promise<ColorScheme> {
  const kept = await readKept(LOCAL_KEEPER, THEME_KEY);
  const scheme = kept.success ? (kept.data as StrTheme | undefined)?.scheme : undefined;
  return parseColorScheme(scheme ?? DEFAULT_THEME.scheme);
}

// The editor, and the keeping that makes its `keep` save (the theme kept in this browser)
const loadThemeEditor = () =>
  Promise.all([import('@stufftr/ui/web/theme-editor'), import('@stufftr/local/web/keep')]);

export function ThemeSwitch({
  theme,
  onChange,
}: {
  theme: StrTheme;
  onChange: (theme: StrTheme) => void;
}) {
  const defined = useDefined(loadThemeEditor);
  if (!defined) return null;
  return (
    <str-theme-editor
      mode="compact"
      apply="preview"
      keep={LOCAL_KEEPER}
      keepKey={THEME_KEY}
      theme={theme}
      onstr-theme-change={(e: CustomEvent<{ theme: StrTheme }>) => onChange(e.detail.theme)}
    />
  );
}
