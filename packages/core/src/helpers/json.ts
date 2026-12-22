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

/**
 * Whether a value nests objects and arrays deeper than `limit` (the value itself is depth 0);
 * iterative, so a deeply nested value from anyone can't overflow the stack checking it
 */
export function nestedDeeperThan(value: unknown, limit: number): boolean {
  const stack: [unknown, number][] = [[value, 0]];
  const seen = new Set<unknown>();
  while (stack.length > 0) {
    const [node, depth] = stack.pop() as [unknown, number];
    if (typeof node !== 'object' || node === null || seen.has(node)) continue;
    if (depth > limit) return true;
    seen.add(node);
    for (const child of Object.values(node)) stack.push([child, depth + 1]);
  }
  return false;
}

/** One JSON Pointer token from a key: `~` as `~0`, `/` as `~1` */
export const escapePointer = (key: string | number): string =>
  String(key).replaceAll('~', '~0').replaceAll('/', '~1');

/** A key from one JSON Pointer token: `~1` as `/`, `~0` as `~` */
export const unescapePointer = (token: string): string =>
  token.replaceAll('~1', '/').replaceAll('~0', '~');

/** A JSON Pointer from its keys (`pointer('a', 0)` → `/a/0`) */
export const pointer = (...keys: Array<string | number>): string =>
  keys.map((key) => `/${escapePointer(key)}`).join('');
