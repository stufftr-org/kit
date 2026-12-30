/**
 * @stufftr/manifest/template - Templates of manifests (#698): `{ pattern, mode }`, written in the
 * envelope as `{ "pattern": "${name} (Beer)", "mode": "raw" }` (`titleTemplate`, `dTagTemplate`,
 * link templates, `alt`). The loader gives the post the pattern with `{fieldId}` placeholders,
 * which this module fills; `fillTemplate` (`templateFill`) fills a whole template by its mode.
 *
 * A placeholder names a field (`{name}`) or a stored key of its value (`{style.code}`: a key of the
 * option selected in an enum field, or of an object value), in either mode.
 */

import { fillPlaceholders, placeholderNames } from '@stufftr/core/helpers/placeholders';
import { matchFieldOption } from './enumOptions';
import type { PostField } from './types';

/**
 * How a template writes values: `text` readably, as the generated `alt` does (ratings with their
 * maximum, option labels, places and references by name, dates as ISO dates, long values cut;
 * a `; `-separated part whose placeholders are all empty is left out); `raw` as stored; `id`, for a
 * d-tag only, by the id of the thing a value names (`templateDTag` of `@stufftr/posts`)
 */
export type TemplateMode = 'text' | 'raw' | 'id';

/** A template: its pattern and how it writes values (required, no default) */
export interface Template {
  pattern: string;
  mode: TemplateMode;
}

/** A template's JSON Schema, for the parts of the format that have one */
export const TEMPLATE_SCHEMA = {
  type: 'object',
  required: ['pattern', 'mode'],
  additionalProperties: false,
  properties: {
    pattern: { type: 'string', minLength: 1 },
    mode: { enum: ['text', 'raw'] },
  },
} as const;

/** A d-tag template's: it may name a thing by its id too */
export const D_TAG_TEMPLATE_SCHEMA = {
  ...TEMPLATE_SCHEMA,
  properties: { ...TEMPLATE_SCHEMA.properties, mode: { enum: ['text', 'raw', 'id'] } },
} as const;

/** Whether a value is a template (`{ pattern, mode }`) */
export const isTemplate = (value: unknown): value is Template =>
  typeof value === 'object' &&
  value !== null &&
  typeof (value as Template).pattern === 'string' &&
  ((value as Template).mode === 'text' || (value as Template).mode === 'raw');

/**
 * A dotted placeholder's stored value (`style.code`): the key of the option selected in an enum
 * field, else of an object value; undefined when there is none
 */
export function storedKey(
  name: string,
  formData: Record<string, unknown>,
  fields: readonly PostField[] = []
): string | undefined {
  const [id = '', ...path] = name.split('.');
  const value = formData[id];
  const field = fields.find((f) => f.id === id);
  if (field && typeof value === 'string' && path.length === 1) {
    const option = matchFieldOption(field, value)?.[path[0] as string];
    if (option !== undefined && option !== null && option !== '') return String(option);
  }
  let inner: unknown = value;
  for (const key of path) {
    inner = typeof inner === 'object' && inner !== null ? Reflect.get(inner, key) : undefined;
  }
  return inner === undefined || inner === null || inner === '' ? undefined : templateText(inner);
}

/**
 * A form value as plain text for templates: a reference to another entity
 * (e.g. a picked brewery) becomes that entity's name without its type
 * ("Russian River Brewing (Brewery)" → "Russian River Brewing"), lists are
 * comma-separated, missing values are empty.
 */
export function templateText(value: unknown): string {
  if (value === undefined || value === null) return '';
  if (Array.isArray(value)) return value.map(templateText).filter(Boolean).join(', ');
  if (typeof value === 'object') {
    const ref = value as { displayName?: unknown; dTag?: unknown };
    const name = typeof ref.displayName === 'string' ? ref.displayName : ref.dTag;
    return typeof name === 'string' ? name.replace(/\s*\([^)]*\)\s*$/, '').trim() : '';
  }
  return String(value);
}

/**
 * Replace every `{fieldId}` placeholder in a template string with the
 * corresponding value from formData (see templateText).
 *
 * - Missing or undefined values become an empty string.
 * - After substitution any run of two or more spaces is collapsed to one.
 * - Leading/trailing whitespace is trimmed.
 *
 * Examples:
 *   interpolateTemplate("{name} (Beer)", { name: "Bitcoin" })  → "Bitcoin (Beer)"
 *   interpolateTemplate("{name}-(beer)", { name: "Bitcoin" })  → "Bitcoin-(beer)"
 *   interpolateTemplate("{a} {b}", { a: "Hello" })             → "Hello"
 *   interpolateTemplate("{a} ({b})", { a: "Hello" })           → "Hello"
 */
export function interpolateTemplate(
  template: string,
  formData: Record<string, unknown>,
  fields: readonly PostField[] = []
): string {
  return (
    fillPlaceholders(template, (key) =>
      key.includes('.') ? (storedKey(key, formData, fields) ?? '') : templateText(formData[key])
    )
      // An empty optional part leaves "()" behind: "Café ({city})" without a city
      .replace(/\(\s*\)/g, '')
      .replace(/\s{2,}/g, ' ')
      .trim()
  );
}

/**
 * Returns the list of field IDs referenced in a template string.
 * Useful for determining which fields drive the generated title/d-tag so the
 * composer can decide what to show in the identity preview.
 *
 * Example:
 *   templateFieldIds("{name} (Beer)")    → ["name"]
 *   templateFieldIds("{brand}-{model}")  → ["brand", "model"]
 */
export function templateFieldIds(template: string): string[] {
  return placeholderNames(template).map((name) => name.split('.')[0] ?? '');
}
