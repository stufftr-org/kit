/**
 * @stufftr/ui - Editing a theme (`StrTheme`) step by step, for a theme editor of any UI library
 * (`/web`'s `<str-theme-editor>` is one): the values its controls show, a theme with one value
 * changed, the theme as JSON and back. Pure functions; every theme they return is checked
 * (`parseTheme`).
 */

import { parseHex, type SeedName, seedNames, seedTokens, toHex } from './palette';
import { type DesignSystem, parseTheme, type StrTheme, type ThemeSize } from './theme';
import { typeTokens } from './tokens';

/** The theme's values a control sets: one at a time */
export type ThemeValueKey =
  | 'design'
  | 'scheme'
  | 'font'
  | 'fontSize'
  | 'roundness'
  | 'elevation'
  | 'size'
  | 'spacing';

/** What a theme editor's controls show: the theme's values, the defaults where it has none */
export interface ThemeControls {
  design: DesignSystem;
  /** `''`: the theme leaves it to the app */
  scheme: '' | 'light' | 'dark' | 'auto';
  /** Every seed as `#rrggbb` (a color input's format) */
  seeds: Record<SeedName, string>;
  font: string;
  fontSize: number;
  roundness: number;
  elevation: number;
  size: ThemeSize;
  spacing: number;
}

/** The values a theme without them has: the tokens' own */
export const themeDefaults: Omit<ThemeControls, 'scheme' | 'font'> = {
  design: 'material',
  seeds: seedTokens.light,
  fontSize: Number.parseFloat(typeTokens['font-size']),
  roundness: 0.5,
  elevation: 1,
  size: 'medium',
  spacing: 1,
};

/** A few font family lists to choose from; the page loads any other font itself */
export const themeFonts: readonly string[] = [
  'system-ui, sans-serif',
  'Georgia, serif',
  'Courier New, Courier, monospace',
];

/** `#rgb` as `#rrggbb`, as a color input takes it; anything else as it is */
const fullHex = (color: string): string => {
  const rgb = parseHex(color);
  return rgb ? toHex(rgb) : color;
};

/** The values a theme editor's controls show for `theme` */
export function themeControls(input: StrTheme): ThemeControls {
  const theme = parseTheme(input);
  const seeds = Object.fromEntries(
    seedNames.map((name) => [name, fullHex(theme.seeds?.[name] ?? themeDefaults.seeds[name])])
  ) as Record<SeedName, string>;
  return {
    design: theme.design ?? themeDefaults.design,
    scheme: theme.scheme ?? '',
    seeds,
    font: theme.font ?? '',
    fontSize: theme.fontSize ?? themeDefaults.fontSize,
    roundness: theme.roundness ?? themeDefaults.roundness,
    elevation: theme.elevation ?? themeDefaults.elevation,
    size: theme.size ?? themeDefaults.size,
    spacing: theme.spacing ?? themeDefaults.spacing,
  };
}

/**
 * The theme with one value set; `undefined` or `''` takes it out (the app's or the tokens' value
 * applies). A value the theme can't have is left out too (`parseTheme`).
 */
export function setThemeValue(
  theme: StrTheme,
  key: ThemeValueKey,
  value: string | number | undefined
): StrTheme {
  const { [key]: _old, ...rest } = theme;
  return parseTheme(value === undefined || value === '' ? rest : { ...rest, [key]: value });
}

/** The theme with one seed color set (`#rgb`, `#rrggbb`); `undefined` takes it out */
export function setThemeSeed(theme: StrTheme, name: SeedName, color: string | undefined): StrTheme {
  const { [name]: _old, ...seeds } = theme.seeds ?? {};
  const next = color === undefined ? seeds : { ...seeds, [name]: color };
  return parseTheme({ ...theme, seeds: next });
}

/** The theme as JSON, as a page or a profile would keep it */
export const themeJson = (theme: StrTheme): string => JSON.stringify(parseTheme(theme), null, 2);

/** A theme read from JSON text: what is valid of it, or why it isn't JSON of a theme */
export type ThemeJsonResult =
  | { readonly ok: true; readonly theme: StrTheme }
  | { readonly ok: false; readonly error: 'json' | 'object' };

/** Reads a theme from JSON text (e.g. pasted into an editor); keeps what is valid (`parseTheme`) */
export function parseThemeJson(text: string): ThemeJsonResult {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return { ok: false, error: 'json' };
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return { ok: false, error: 'object' };
  }
  return { ok: true, theme: parseTheme(value) };
}

/** Which of `themes` is the same theme as `theme` (as checked JSON); -1 when none is */
export const themeIndex = (theme: StrTheme, themes: readonly StrTheme[]): number => {
  const json = themeJson(theme);
  return themes.findIndex((other) => themeJson(other) === json);
};
