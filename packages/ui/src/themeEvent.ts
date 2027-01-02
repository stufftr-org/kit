/**
 * @stufftr/ui - A theme as a Nostr event (#714): kind 36767, the format of Ditto's NIP.md, which
 * other apps read too. Its three colors are standard tags (`c`: `background` is our `surface` seed);
 * what only we know (light or dark, other seeds, font, roundness, …) is JSON in one tag of ours,
 * `stufftr-theme`. Its fonts and pictures (`f`, `bg`) are neither written nor read: nothing is
 * loaded from an address in somebody else's theme.
 */

import { contrastRatio, parseHex, toHex } from './palette';
import { roleColors } from './roleColors';
import { parseTheme, type StrTheme, themeSeeds } from './theme';
import { parseLooks, type ThemePreset } from './themeLooks';

/** A theme others can use (addressable) */
export const THEME_KIND = 36767;

/** The tag with what the standard ones can't say, as JSON (`StrTheme`) */
export const THEME_TAG = 'stufftr-theme';

/** The seeds the standard colors stand for: the dark ones in a theme that is only dark */
const seedsKey = (theme: StrTheme) => (theme.scheme === 'dark' ? 'darkSeeds' : 'seeds');

const sixDigits = (color: string): string => {
  const rgb = parseHex(color);
  return rgb ? toHex(rgb) : color;
};

/** The tags of a theme's event; `content` stays empty. `d` names it among its author's themes */
export function themeEventTags(input: StrTheme, d: string, title: string): [string, ...string[]][] {
  const theme = parseTheme(input);
  const mode = theme.scheme === 'dark' ? 'dark' : 'light';
  const colors = roleColors(mode, themeSeeds(theme, mode));
  const key = seedsKey(theme);
  const { primary: _primary, surface: _surface, ...others } = theme[key] ?? {};
  // Without the seeds the standard tags have; an empty one isn't written (`parseTheme`)
  const rest = parseTheme({ ...theme, [key]: others });
  return [
    ['d', d],
    ['title', title],
    ['alt', `Custom theme: ${title}`],
    ['c', sixDigits(colors.surface), 'background'],
    ['c', sixDigits(colors['on-surface']), 'text'],
    ['c', sixDigits(colors.primary), 'primary'],
    [THEME_TAG, JSON.stringify(rest)],
  ];
}

const parsed = (json: string | undefined): StrTheme | undefined => {
  if (json === undefined) return undefined;
  try {
    return parseTheme(JSON.parse(json));
  } catch {
    return undefined;
  }
};

/**
 * The theme in an event's tags, with its name; undefined without a valid background and primary
 * color. Another app's theme is light or dark by its background; its text color isn't used, ours is
 * made to be readable on it
 */
export function themeFromTags(tags: readonly (readonly string[])[]): ThemePreset | undefined {
  const value = (name: string) => tags.find((tag) => tag[0] === name)?.[1];
  const color = (role: string) => tags.find((tag) => tag[0] === 'c' && tag[2] === role)?.[1];
  const [surface, primary] = [color('background'), color('primary')];
  if (!surface || !primary || !parseHex(surface) || !parseHex(primary)) return undefined;
  const isDark = contrastRatio(surface, '#ffffff') > contrastRatio(surface, '#000000');
  const ours = parsed(value(THEME_TAG)) ?? { scheme: isDark ? 'dark' : 'light' };
  const key = seedsKey(ours);
  const theme = { ...ours, [key]: { ...ours[key], primary, surface } };
  return parseLooks([{ label: value('title')?.trim() || value('d'), theme }])[0];
}
