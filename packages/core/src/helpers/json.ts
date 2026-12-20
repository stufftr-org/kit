/**
 * @stufftr/core/helpers - JSON values: plain objects, comparing values, and JSON Pointers
 * (RFC 6901)
 */

/** Whether a value is a plain object (not `null`, not an array) */
export const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Whether two JSON values are the same: arrays item by item, objects key by key in any order */
export const sameValue = (a: unknown, b: unknown): boolean => {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b))
    return a.length === b.length && a.every((item, i) => sameValue(item, b[i]));
  if (isObject(a) && isObject(b)) {
    const keys = Object.keys(a);
    return (
      keys.length === Object.keys(b).length &&
      keys.every((key) => Object.hasOwn(b, key) && sameValue(a[key], b[key]))
    );
  }
  return false;
};

/** One JSON Pointer token from a key: `~` as `~0`, `/` as `~1` */
export const escapePointer = (key: string | number): string =>
  String(key).replaceAll('~', '~0').replaceAll('/', '~1');

/** A key from one JSON Pointer token: `~1` as `/`, `~0` as `~` */
export const unescapePointer = (token: string): string =>
  token.replaceAll('~1', '/').replaceAll('~0', '~');

/** A JSON Pointer from its keys (`pointer('a', 0)` → `/a/0`) */
export const pointer = (...keys: Array<string | number>): string =>
  keys.map((key) => `/${escapePointer(key)}`).join('');
