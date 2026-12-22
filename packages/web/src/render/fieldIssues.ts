/**
 * What a field found beyond its value's own checks (#560): its input fires this (detail
 * `{ errors?, warnings? }`, texts, bubbling and composed), and `<str-field-frame>` fires it with
 * its plugin's `check`. The frame shows them under the field; `StrPost` refuses to publish while
 * a field has errors, and asks first while one has warnings. Empty lists clear them.
 */
export const FIELD_ISSUES_EVENT = 'str-field-issues';

/** A field's issues: what blocks publishing, and what is only said */
export interface FieldIssues {
  errors: readonly string[];
  warnings: readonly string[];
}

const texts = (list: unknown): string[] =>
  Array.isArray(list) ? list.filter((item): item is string => typeof item === 'string') : [];

/** The issues an event carries (missing lists empty) */
export const issuesOf = (event: Event): FieldIssues => {
  const detail = (event as CustomEvent<{ errors?: unknown; warnings?: unknown }>).detail;
  return { errors: texts(detail?.errors), warnings: texts(detail?.warnings) };
};
