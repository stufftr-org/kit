/**
 * @stufftr/manifest/objectPath - Dotted paths into structured content (`mapTo[].path`, #651)
 *
 * A path like `ratings.wifi` comes from a manifest, which may come from a relay: its segments
 * `__proto__`, `constructor` and `prototype` are refused (the loader reports them as a schema
 * issue), so writing a value can't reach an object's prototype. Reading follows own keys only.
 */

/** Segments a path may not have */
export const UNSAFE_SEGMENTS: readonly string[] = ['__proto__', 'constructor', 'prototype'];

/** The same as a regular expression, for the manifest's schema */
export const UNSAFE_PATH_PATTERN = `(^|\\.)(${UNSAFE_SEGMENTS.join('|')})(\\.|$)`;

/** A path with none of the unsafe segments, as a pattern (for validators without `not`) */
export const SAFE_PATH_PATTERN = `^(?!(?:.*\\.)?(?:${UNSAFE_SEGMENTS.join('|')})(?:\\.|$))`;

/** Whether a path has none of the unsafe segments */
export const isSafePath = (path: string): boolean =>
  !path.split('.').some((segment) => UNSAFE_SEGMENTS.includes(segment));

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** The value at a path, by own keys; undefined if a step is missing or the path is unsafe */
export function valueAtPath(root: unknown, path: string): unknown {
  if (!isSafePath(path)) return undefined;
  let value = root;
  for (const segment of path.split('.')) {
    if (typeof value !== 'object' || value === null || !Object.hasOwn(value, segment)) {
      return undefined;
    }
    value = (value as Record<string, unknown>)[segment];
  }
  return value;
}

/**
 * Sets the value at a path in an object being built, making the objects on the way (replacing
 * a step that isn't one). Returns false, changing nothing, for an unsafe path.
 */
export function setValueAtPath(
  root: Record<string, unknown>,
  path: string,
  value: unknown
): boolean {
  if (!isSafePath(path)) return false;
  const segments = path.split('.');
  const last = segments.pop() as string;
  let current = root;
  for (const segment of segments) {
    const next = Object.hasOwn(current, segment) ? current[segment] : undefined;
    if (!isRecord(next)) current[segment] = {};
    current = current[segment] as Record<string, unknown>;
  }
  current[last] = value;
  return true;
}
