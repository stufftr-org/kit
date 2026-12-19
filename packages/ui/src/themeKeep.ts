/**
 * @stufftr/ui - Keeping a reader's theme (#713, Q29): through the user's choices (`keepConsent`).
 * In the settings all the user's apps share (`Keeper.shared`: evolustr's settings event, the
 * `nostr` target) the theme is two settings: the standard `theme` (`light`, `dark` or `system`),
 * which every app reads, and the full theme (design system, colours, roundness) as
 * `x-stufftr-theme`. Reading prefers the full one, else builds a theme from `theme`.
 */

import { type KeepResult, keeperOf, LOCAL_KEEPER, readKept } from './keep';
import { knownKeepPlace, readKeptValue, shareKept } from './keepConsent';
import { parseTheme, type StrTheme } from './theme';

/** The shared setting every app reads: `light`, `dark` or `system` (evolustr's standard key) */
export const SHARED_SCHEME_KEY = 'theme';

/** The full theme among the shared settings (a namespaced key, as evolustr says for new ones) */
export const SHARED_THEME_KEY = 'x-stufftr-theme';

/** The theme as the shared settings keep it: its scheme as `theme`, the whole as `x-stufftr-theme` */
export function themeSettings(theme: StrTheme): Record<string, unknown> {
  const { scheme } = theme;
  return {
    [SHARED_SCHEME_KEY]: scheme === 'light' || scheme === 'dark' ? scheme : 'system',
    [SHARED_THEME_KEY]: parseTheme(theme),
  };
}

/** A theme from the shared settings: the full one, else one with only the scheme; else none */
export function themeFromSettings(full: unknown, scheme: unknown): StrTheme | undefined {
  if (typeof full === 'object' && full !== null) return parseTheme(full);
  if (scheme === 'light' || scheme === 'dark') return { scheme };
  return scheme === 'system' ? { scheme: 'auto' } : undefined;
}

const asTheme = (read: KeepResult<unknown>): KeepResult<StrTheme | undefined> =>
  read.success
    ? { success: true, data: read.data === undefined ? undefined : parseTheme(read.data) }
    : read;

/**
 * The theme kept for `key` in `target`: where the user keeps it (`readKeptValue`); from shared
 * settings this device's copy first, then `x-stufftr-theme`, else `theme`
 */
export async function readKeptTheme(
  target: string,
  key: string
): Promise<KeepResult<StrTheme | undefined>> {
  if (!keeperOf(target)?.shared) return asTheme(await readKeptValue(target, key));
  const own = await readKept(LOCAL_KEEPER, key);
  if (!own.success || own.data !== undefined) return asTheme(own);
  if (knownKeepPlace(target, key) === LOCAL_KEEPER) return { success: true, data: undefined };
  const full = await readKept(target, SHARED_THEME_KEY);
  if (!full.success) return full;
  if (full.data !== undefined) return { success: true, data: themeFromSettings(full.data, null) };
  const scheme = await readKept(target, SHARED_SCHEME_KEY);
  return scheme.success
    ? { success: true, data: themeFromSettings(undefined, scheme.data) }
    : scheme;
}

/**
 * "Use for all apps": the theme written to an explicit target, after the user agreed; in shared
 * settings as `theme` and `x-stufftr-theme` (`themeSettings`). Resolves to where it went
 */
export function shareKeptTheme(
  target: string,
  key: string,
  theme: StrTheme,
  options: { label?: string } = {}
): Promise<KeepResult<string>> {
  const values = keeperOf(target)?.shared ? themeSettings(theme) : { [key]: parseTheme(theme) };
  return shareKept(target, key, values, options);
}
