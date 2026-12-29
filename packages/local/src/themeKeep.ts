/**
 * @stufftr/local - Keeping a reader's theme (#713, Q29): through the user's choices (`keepConsent`).
 * In the settings all the user's apps share (`Keeper.shared`: evolustr's settings event, the
 * `nostr` target) the theme is two settings: the standard `theme` (`light`, `dark` or `system`),
 * which every app reads, and the full theme (design system, colours, roundness) as
 * `x-stufftr-theme`. Reading prefers the full one, else builds a theme from `theme`. Both are
 * registered as shared settings (`registerThemeSettings`, Q31 on #713): `/web/keep` does it when
 * it loads; an app that shares a theme with its own UI calls it once. The theme is `@stufftr/ui`'s
 * `StrTheme` as JSON: kept as it is, and read back as it was; the caller parses it (`parseTheme`).
 */

import { isObject } from '@stufftr/core/helpers/json';
import { DEVICE_KEEPER, type KeepResult, keeperOf, readKept, removeKept } from './keep';
import { knownKeepPlace } from './keepChoices';
import { readKeptValue, shareKept } from './keptValues';
import { registerSharedSetting } from './sharedSettings';
import { DEFAULT_THEME_KEEP_MESSAGES, type ThemeKeepMessages } from './themeKeepMessages';

/** A theme as JSON (`@stufftr/ui`'s `StrTheme`): only its `scheme` is read here */
export type KeptTheme = { readonly scheme?: unknown } & Readonly<Record<string, unknown>>;

/** The shared setting every app reads: `light`, `dark` or `system` (evolustr's standard key) */
export const SHARED_SCHEME_KEY = 'theme';

/** The full theme among the shared settings (a namespaced key, as evolustr says for new ones) */
export const SHARED_THEME_KEY = 'x-stufftr-theme';

/**
 * Registers the theme's two shared settings (`theme`, `x-stufftr-theme`) with what each holds;
 * returns the function that takes them out again
 */
export function registerThemeSettings(messages: Partial<ThemeKeepMessages> = {}): () => void {
  const m = { ...DEFAULT_THEME_KEEP_MESSAGES, ...messages };
  const stops = [
    registerSharedSetting(SHARED_SCHEME_KEY, m.schemeSetting),
    registerSharedSetting(SHARED_THEME_KEY, m.themeSetting),
  ];
  return () => {
    for (const stop of stops) stop();
  };
}

/** The theme as the shared settings keep it: its scheme as `theme`, the whole as `x-stufftr-theme` */
export function themeSettings(theme: KeptTheme): Record<string, unknown> {
  const { scheme } = theme;
  return {
    [SHARED_SCHEME_KEY]: scheme === 'light' || scheme === 'dark' ? scheme : 'system',
    [SHARED_THEME_KEY]: theme,
  };
}

/** A theme from the shared settings: the full one, else one with only the scheme; else none */
export function themeFromSettings(full: unknown, scheme: unknown): KeptTheme | undefined {
  if (isObject(full)) return full as KeptTheme;
  if (scheme === 'light' || scheme === 'dark') return { scheme };
  return scheme === 'system' ? { scheme: 'auto' } : undefined;
}

const asTheme = (read: KeepResult<unknown>): KeepResult<KeptTheme | undefined> =>
  read.success ? { success: true, data: themeFromSettings(read.data, null) } : read;

/**
 * The theme kept for `key` in `target`: where the user keeps it (`readKeptValue`); from shared
 * settings this device's copy first, then `x-stufftr-theme`, else `theme`
 */
export async function readKeptTheme(
  target: string,
  key: string
): Promise<KeepResult<KeptTheme | undefined>> {
  if (!keeperOf(target)?.shared) return asTheme(await readKeptValue(target, key));
  const own = await readKept(DEVICE_KEEPER, key);
  if (!own.success || own.data !== undefined) return asTheme(own);
  if (knownKeepPlace(target, key) === DEVICE_KEEPER) return { success: true, data: undefined };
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
 * settings as `theme` and `x-stufftr-theme` (`themeSettings`). Resolves to where it went. Once
 * shared, this device's own copy goes, so changes from other devices arrive (review 6472229869);
 * a change made here afterwards is this device's own again until it is shared
 */
export async function shareKeptTheme(
  target: string,
  key: string,
  theme: KeptTheme,
  options: { label?: string } = {}
): Promise<KeepResult<string>> {
  const shared = keeperOf(target)?.shared;
  const values = shared ? themeSettings(theme) : { [key]: theme };
  const place = await shareKept(target, key, values, options);
  if (shared && place.success && place.data !== DEVICE_KEEPER) await removeKept(DEVICE_KEEPER, key);
  return place;
}
