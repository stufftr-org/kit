/**
 * @stufftr/manifest/valueSchema - A field's value contract as JSON Schema (#651)
 *
 * The contract is `input.value.schema`. Short forms expand into it: `type` (a JSON Schema type, or
 * one of ours as a `$ref` to the shared definitions; `<type>[]` an array of them) and
 * `input.options` (the schema's `enum`). A list's length is the schema's `maxItems`: a list plugin
 * holding one value has `maxItems: 1`, and still holds a list (`listValue`). A given schema with its own `type`, `$ref` or `enum`
 * replaces the short form (the manifest editor warns, `loadManifest`); one without them refines it
 * (`minimum`, `maximum`, `default`). Pure: works on any field, loaded or written in code.
 */

import type { JsonSchema } from '@stufftr/core/helpers/jsonSchema';
import type { Result } from '@stufftr/core/helpers/result';
import { optionValue } from './enumOptions';
import { formatDef } from './formatDefs';
import { groupFields, isGroupField, rowLabel } from './groupFields';
import { DEFAULT_SCHEMA_MESSAGES, type SchemaMessages, schemaIssueText } from './schemaMessages';
import { type SchemaIssue, validateValue } from './schemaValidation';
import type { BaseFieldType, FieldType, PostField, ValidationError } from './types';

/** What a field's value schema is made of: its short form `type` and its `input` */
export type ValueField = Pick<PostField, 'type' | 'input'> & Partial<Pick<PostField, 'uiPlugin'>>;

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

/** Whether a type is a list of values (`string[]`) */
export const isListType = (type: FieldType | undefined): boolean => !!type?.endsWith('[]');

/** The type of one value: `string` for `string[]` */
export const baseType = (type: FieldType): BaseFieldType =>
  (isListType(type) ? type.slice(0, -2) : type) as BaseFieldType;

/** One row of a group: its fields' values by id (#558) */
const groupSchema = (field: ValueField): SchemaObject => {
  const fields = groupFields(field);
  const required = fields.filter((sub) => sub.required && !hasRule(sub)).map((sub) => sub.id);
  return {
    type: 'object',
    properties: Object.fromEntries(fields.map((sub) => [sub.id, valueSchema(sub)])),
    ...(required.length ? { required } : {}),
  };
};

/** A field a rule may hide is required only while it's shown (`groupRequiredErrors`) */
const hasRule = (field: PostField): boolean => typeof field.visibility?.edit === 'object';

/** The schema of one value of the field's short form */
function oneValue(field: ValueField): SchemaObject {
  const base = field.type === undefined ? undefined : baseType(field.type);
  switch (base) {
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
      return formatDef(base);
    case 'object':
      return isGroupField(field) ? groupSchema(field) : { type: 'object' };
    default:
      return { type: 'string' };
  }
}

/** The schema the short form (`type`, `options`) expands to */
export function shortFormSchema(field: ValueField): SchemaObject {
  const one = oneValue(field);
  return isListType(field.type) ? { type: 'array', items: one } : one;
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

/** A number field's limits: its schema's `minimum` and `maximum`, its input's `step` (above 0) */
export function numberLimits(field: ValueField): { min?: number; max?: number; step?: number } {
  const step = field.input?.step;
  return {
    min: schemaNumber(field, 'minimum'),
    max: schemaNumber(field, 'maximum'),
    step: typeof step === 'number' && step > 0 ? step : undefined,
  };
}

/** A number within the field's limits: clamped to `minimum` and `maximum`, on a `step` from `minimum` */
export function fitNumber(field: ValueField, value: number): number {
  const { min, max, step } = numberLimits(field);
  let next = value;
  if (min !== undefined) next = Math.max(min, next);
  if (max !== undefined) next = Math.min(max, next);
  if (step !== undefined && min !== undefined) {
    next = Number((min + Math.round((next - min) / step) * step).toFixed(10));
  }
  return next;
}

/** Whether the field holds a list: its type is a list type, or its schema an array */
export const isListField = (field: ValueField): boolean =>
  isListType(field.type) ||
  (field.type === undefined && [schemaKeyword(field, 'type')].flat().includes('array'));

/** Whether the field takes several values: a list without `maxItems: 1` */
export const allowsSeveral = (field: ValueField): boolean =>
  isListField(field) && schemaNumber(field, 'maxItems') !== 1;

/** Whether a list field with `count` values takes another (`maxItems`) */
export const canAddItem = (field: ValueField, count: number): boolean =>
  allowsSeveral(field) && count < (schemaNumber(field, 'maxItems') ?? Number.POSITIVE_INFINITY);

/**
 * A list field's value as its list. Readers accept both shapes: a single value is the list of it
 * (NIP-78 JSON content holds one when `maxItems` is 1, and old posts may hold one after a manifest
 * raised `maxItems`), nothing is the empty list.
 */
export const listValue = (value: unknown): unknown[] =>
  value === undefined || value === null ? [] : Array.isArray(value) ? value : [value];

/** The field's default value (`default` of its schema), prefilled in composers */
export const fieldDefault = (field: ValueField): unknown => schemaKeyword(field, 'default');

/** An issue in words; in a group with the field it's in and its row: `Start (2): Must be …` */
function issueText(field: PostField, issue: SchemaIssue, messages?: SchemaMessages): string {
  const text = schemaIssueText(issue, messages);
  if (!isGroupField(field)) return text;
  const path = issue.location.split('/').slice(1);
  const row = isListField(field) ? Number(path.shift() ?? Number.NaN) : Number.NaN;
  const [missing] = issue.keyword === 'required' ? [issue.limit].flat() : [];
  const sub = groupFields(field).find((f) => f.id === (path[0] ?? missing));
  if (!sub) return text;
  const label = rowLabel(sub.metadata?.label || sub.id, Number.isNaN(row) ? undefined : row);
  const inner = { ...issue, location: `/${path.slice(1).join('/')}` };
  return missing === undefined || path.length > 0
    ? `${label}: ${issueText(sub, inner, messages)}`
    : `${label}: ${(messages ?? DEFAULT_SCHEMA_MESSAGES).requiredValue ?? 'Required'}`;
}

/** Checks a value against the field's contract; the first issue in words, if it fails */
export function validateFieldValue(
  field: PostField,
  value: unknown,
  messages?: SchemaMessages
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
      message: issue ? issueText(field, issue, messages) : 'Invalid value',
      code: 'INVALID_VALUE',
    },
  };
}
