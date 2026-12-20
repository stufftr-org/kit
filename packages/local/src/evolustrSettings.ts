/**
 * Evolustr's shared settings (its SPEC §9): one kind 30078 event per user, `d` =
 * `evolustr:settings:v1`, its content a document NIP-44 encrypted to the user,
 * `{ v: 1, values: { <key>: { value, at } } }`, merged per field (the newer `at` wins; unknown keys
 * kept). Standard keys (§9.2: `theme`, `language`, `locale`, `timeZone`, `reducedMotion`,
 * `fontScale`, `density`) take only their values; new keys are namespaced, `x-<vendor>-<name>`.
 * Any app the user lets decrypt reads it: harmless preferences only. Pure functions, written to
 * match `@evolustr/core`'s `parseSettings`, `mergeSettings` and `setSetting` (checked against them
 * in the tests) without depending on it.
 */

import { fail, ok, type Result } from './store';

/** The `d` tag of the shared settings event */
export const SETTINGS_D_TAG = 'evolustr:settings:v1';

/** Kind of NIP-78 app data, the settings event's */
export const APP_DATA_KIND = 30078;

/** Our namespace for keys evolustr doesn't define */
export const SETTINGS_NAMESPACE = 'x-stufftr-';

export interface SettingEntry {
  readonly value: unknown;
  /** Unix seconds of the change */
  readonly at: number;
}

export interface SettingsDoc {
  readonly v: 1;
  readonly values: Readonly<Record<string, SettingEntry>>;
}

export const emptySettingsDoc: SettingsDoc = { v: 1, values: {} };

const text = (max: number) => (v: unknown) =>
  typeof v === 'string' && v.length > 0 && v.length <= max;

/** The standard keys and their values (SPEC §9.2) */
const STANDARD: Readonly<Record<string, (v: unknown) => boolean>> = {
  theme: (v) => v === 'light' || v === 'dark' || v === 'system',
  language: text(35),
  locale: text(35),
  timeZone: text(64),
  reducedMotion: (v) => typeof v === 'boolean',
  fontScale: (v) => typeof v === 'number' && v >= 0.75 && v <= 2,
  density: (v) => v === 'compact' || v === 'comfortable',
};

/** Whether `key` is a standard setting */
export const isStandardSetting = (key: string): boolean => Object.hasOwn(STANDARD, key);

/** Whether `value` may be kept under `key`: a standard key's value, any value of an `x-` key */
export const isValidSetting = (key: string, value: unknown): boolean =>
  isStandardSetting(key) ? (STANDARD[key]?.(value) ?? false) : key.startsWith('x-');

/**
 * Whether `key` (as `settingsKey` names it) is one a component may write to the shared event: a
 * standard key, or a fixed namespaced one (`x-stufftr-theme`); never a page's value
 * (`x-stufftr-<page>#<pointer>`: an address, a `#`, a JSON Pointer). Q30 on #713
 */
export const isComponentSetting = (key: string): boolean =>
  isStandardSetting(key) || /^x-[a-z0-9]+-[a-z0-9-]+$/.test(key);

/** The settings key a value is kept under: standard and `x-` keys as they are, others `x-stufftr-<key>` */
export const settingsKey = (key: string): string =>
  isStandardSetting(key) || key.startsWith('x-') ? key : `${SETTINGS_NAMESPACE}${key}`;

/** A plain map with no prototype: `__proto__` is an ordinary key */
const emptyValues = (): Record<string, SettingEntry> =>
  Object.create(null) as Record<string, SettingEntry>;

/** The document in an event's (decrypted) content */
export function parseSettingsDoc(json: string): Result<SettingsDoc> {
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    return fail('The settings are not JSON');
  }
  if (typeof data !== 'object' || data === null || (data as { v?: unknown }).v !== 1) {
    return fail('Unknown settings version');
  }
  const raw = (data as { values?: unknown }).values;
  if (typeof raw !== 'object' || raw === null) return fail('The settings have no values');
  const values = emptyValues();
  for (const [key, entry] of Object.entries(raw)) {
    const e = entry as Partial<SettingEntry> | null;
    if (typeof e === 'object' && e !== null && typeof e.at === 'number' && 'value' in e) {
      values[key] = { value: e.value, at: e.at };
    }
  }
  return ok({ v: 1, values });
}

/** Per field, the newer `at` wins (on a tie, the greater JSON); keys of both are kept */
export function mergeSettingsDocs(a: SettingsDoc, b: SettingsDoc): SettingsDoc {
  const values = Object.assign(emptyValues(), a.values);
  for (const [key, entry] of Object.entries(b.values)) {
    const mine = values[key];
    if (
      mine === undefined ||
      entry.at > mine.at ||
      (entry.at === mine.at && JSON.stringify(entry.value) > JSON.stringify(mine.value))
    ) {
      values[key] = entry;
    }
  }
  return { v: 1, values };
}

/** The document with `values` set at `at` (as the user's latest); fails on a value its key doesn't take */
export function setSettings(
  doc: SettingsDoc,
  values: Readonly<Record<string, unknown>>,
  at: number
): Result<SettingsDoc> {
  const changed = emptyValues();
  for (const [key, value] of Object.entries(values)) {
    if (!isValidSetting(key, value)) return fail(`Invalid value for the setting "${key}"`);
    changed[key] = { value, at };
  }
  return ok({ v: 1, values: Object.assign(emptyValues(), doc.values, changed) });
}

/** The value of `key`: undefined when there is none, or a standard key holds one it doesn't take */
export function settingValue(doc: SettingsDoc, key: string): unknown {
  const value = Object.hasOwn(doc.values, key) ? doc.values[key]?.value : undefined;
  return value !== undefined && isValidSetting(key, value) ? value : undefined;
}
