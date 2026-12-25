/**
 * @stufftr/core/helpers - Reading JSON an app stored (`localStorage`): what is there may be from
 * an older version, or changed by hand, so its shape is checked and never assumed (#768)
 */

// No DOM types here: this package also runs without a browser
declare const localStorage: { getItem: (key: string) => string | null } | undefined;

/** The stored value as `T`, repaired where it can be; undefined when it isn't one */
export type StoredAs<T> = (value: unknown) => T | undefined;

/** A stored text's value; `fallback` for none, broken JSON or another shape */
export function parseStored<T>(text: string | null | undefined, as: StoredAs<T>, fallback: T): T {
  if (text === null || text === undefined) return fallback;
  try {
    return as(JSON.parse(text)) ?? fallback;
  } catch {
    return fallback;
  }
}

/** `parseStored` of a `localStorage` key; `fallback` also without storage (private mode, a server) */
export function readStoredJson<T>(key: string, as: StoredAs<T>, fallback: T): T {
  try {
    const store = typeof localStorage === 'undefined' ? undefined : localStorage;
    return parseStored(store?.getItem(key), as, fallback);
  } catch {
    return fallback;
  }
}

/** A list's items that are `T`; undefined for no list */
export const listOf =
  <T>(is: (item: unknown) => item is T): StoredAs<T[]> =>
  (value) =>
    Array.isArray(value) ? value.filter(is) : undefined;

/** An object's entries whose values are `T`; undefined for no object */
export const recordOf =
  <T>(is: (item: unknown) => item is T): StoredAs<Record<string, T>> =>
  (value) =>
    typeof value === 'object' && value !== null && !Array.isArray(value)
      ? Object.fromEntries(
          Object.entries(value).filter((entry): entry is [string, T] => is(entry[1]))
        )
      : undefined;

export const isString = (value: unknown): value is string => typeof value === 'string';
export const isBoolean = (value: unknown): value is boolean => typeof value === 'boolean';
