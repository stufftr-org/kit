/**
 * Whether a field's value counts as not given: `undefined`, `null`, `''` or an empty list. `0`,
 * `false` and `{}` are values. Forms, checks and publishing use it for "required" and "hide when
 * empty".
 */
export const isEmptyValue = (value: unknown): boolean =>
  value === undefined ||
  value === null ||
  value === '' ||
  (Array.isArray(value) && value.length === 0);
