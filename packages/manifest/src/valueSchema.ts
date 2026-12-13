/**
 * @stufftr/manifest/valueSchema - A field's value contract as JSON Schema (#651)
 *
 * The contract is `input.value.schema`. Short forms expand into it: `type` (a JSON Schema type, or
 * one of ours as a `$ref` to the shared definitions), `input.options` (the schema's `enum`) and
 * `input.multiple` (an array of them). A given schema with its own `type`, `$ref` or `enum`
 * replaces the short form (the manifest editor warns, `loadManifest`); one without them refines it
 * (`minimum`, `maximum`, `default`). Pure: works on any field, loaded or written in code.
 */

import type { JsonSchema } from '@stufftr/core/helpers/jsonSchema';
import type { Result } from '@stufftr/core/helpers/result';
import { optionValue } from './enumOptions';
import { formatDef } from './formatDefs';
import { schemaIssueText, validateValue } from './schemaValidation';
import type { PostField, ValidationError } from './types';

/** What a field's value schema is made of: its short form `type` and its `input` */
export type ValueField = Pick<PostField, 'type' | 'input'>;

type SchemaObject = { readonly [keyword: string]: unknown };

const isObject = (schema: unknown): schema is SchemaObject =>
  typeof schema === 'object' && schema !== null && !Array.isArray(schema);

/** Keywords by which a given schema replaces the short form instead of refining it */
const REPLACING = ['type', '$ref', 'enum', 'const', 'anyOf', 'oneOf', 'allOf'];

/** Whether a field's own schema replaces its short form (`type`) */
export const replacesShortForm = (field: ValueField): boolean => {
  const given = field.input?.value?.schema;
  return isObject(given) && REPLACING.some((keyword) => keyword in given);
};

/** The schema of one value of the field's short form */
function oneValue(field: ValueField): SchemaObject {
  switch (field.type) {
    case 'number':
      return { type: 'number' };
    case 'boolean':
      return { type: 'boolean' };
    case 'enum':
      return { enum: (field.input?.options ?? []).map(optionValue) };
    case 'geo':
    case 'ref':
    case 'date':
    case 'profile':
      return formatDef(field.type);
    case 'object':
      return { type: 'object' };
    default:
      return { type: 'string' };
  }
}

/** The schema the short form (`type`, `options`, `multiple`) expands to */
export function shortFormSchema(field: ValueField): SchemaObject {
  const one = oneValue(field);
  if (field.input?.multiple === true) return { type: 'array', items: one };
  // Text and plugin objects: one or a list, as plugins with lists (media, hashtags) give them
  if (field.type === 'string') return { type: ['string', 'array'], items: { type: 'string' } };
  if (field.type === 'object') return { type: ['object', 'array'], items: { type: 'object' } };
  return one;
}

// Cache: fields are immutable data, their schema computed once
const schemas = new WeakMap<ValueField, JsonSchema>();

/** The field's value contract: its own schema, the short form, or the short form refined */
export function valueSchema(field: ValueField): JsonSchema {
  const cached = schemas.get(field);
  if (cached !== undefined) return cached;
  const given = field.input?.value?.schema;
  const schema =
    given === undefined || typeof given === 'boolean'
      ? (given ?? shortFormSchema(field))
      : replacesShortForm(field)
        ? given
        : { ...shortFormSchema(field), ...given };
  schemas.set(field, schema);
  return schema;
}

/** A keyword of the field's schema (`maximum`, `maxItems`, `default`), if it has it */
export const schemaKeyword = (field: ValueField, keyword: string): unknown => {
  const schema = valueSchema(field);
  return isObject(schema) ? schema[keyword] : undefined;
};

/** A numeric keyword of the field's schema (`minimum`, `maximum`, `maxItems`), if it has it */
export const schemaNumber = (field: ValueField, keyword: string): number | undefined => {
  const value = schemaKeyword(field, keyword);
  return typeof value === 'number' ? value : undefined;
};

/** The field's default value (`default` of its schema), prefilled in composers */
export const fieldDefault = (field: ValueField): unknown => schemaKeyword(field, 'default');

/** Checks a value against the field's contract; the first issue in words, if it fails */
export function validateFieldValue(
  field: PostField,
  value: unknown,
  messages?: Readonly<Record<string, string>>
): Result<void, ValidationError> {
  // JSON has no NaN or Infinity, which number inputs can give: not a number
  const result =
    typeof value === 'number' && !Number.isFinite(value)
      ? { success: false as const, error: [{ keyword: 'type', location: '', limit: 'number' }] }
      : validateValue(value, valueSchema(field));
  if (result.success) return result;
  const [issue] = result.error;
  return {
    success: false,
    error: {
      field: field.id,
      message: issue ? schemaIssueText(issue, messages) : 'Invalid value',
      code: 'INVALID_VALUE',
    },
  };
}
