/**
 * @stufftr/manifest/schemaMessages - Schema issues in words (#651), apart from the validation so
 * translations replace only this: an app passes its own texts to `schemaIssueText`
 */

import type { SchemaIssue } from './schemaValidation';

/** Texts for schema issues, by keyword; `{limit}` is the keyword's value */
export type SchemaMessages = Readonly<Record<string, string>>;

/** English defaults; an app translates them by passing its own (`schemaIssueText`) */
export const DEFAULT_SCHEMA_MESSAGES: SchemaMessages = {
  type: 'Must be of type {limit}',
  $ref: "The field's schema can't be used",
  enum: 'Must be one of the allowed values',
  const: 'Must be {limit}',
  required: 'Required: {limit}',
  // A missing value in a group, after its field's label
  requiredValue: 'Required',
  // A required field left empty, `{limit}` its label (#691, round 7)
  requiredField: '{limit} is required',
  minimum: 'Must be at least {limit}',
  maximum: 'Must be at most {limit}',
  exclusiveMinimum: 'Must be more than {limit}',
  exclusiveMaximum: 'Must be less than {limit}',
  multipleOf: 'Must be a multiple of {limit}',
  minLength: 'Must be at least {limit} characters long',
  maxLength: 'Must be at most {limit} characters long',
  pattern: "Isn't in the expected form",
  format: "Isn't a valid {limit}",
  minItems: 'Must have at least {limit} items',
  maxItems: 'Must have at most {limit} items',
  uniqueItems: 'Must not repeat items',
  minProperties: 'Must have at least {limit} entries',
  maxProperties: 'Must have at most {limit} entries',
  anyOf: "Doesn't match any of the allowed forms",
  oneOf: "Doesn't match exactly one of the allowed forms",
  not: "Isn't allowed",
  invalid: "Isn't valid",
};

const show = (limit: unknown): string =>
  Array.isArray(limit) ? limit.join(', ') : typeof limit === 'object' ? '' : String(limit);

/** An issue in words, from `messages` (default English) */
export function schemaIssueText(
  issue: SchemaIssue,
  messages: SchemaMessages = DEFAULT_SCHEMA_MESSAGES
): string {
  const text = messages[issue.keyword] ?? messages.invalid ?? DEFAULT_SCHEMA_MESSAGES.invalid ?? '';
  return text.replaceAll('{limit}', show(issue.limit));
}

/** A required field left empty, in words: "Rating is required" (forms and publishing alike) */
export const requiredFieldText = (label: string, messages?: SchemaMessages): string =>
  (
    messages?.requiredField ??
    DEFAULT_SCHEMA_MESSAGES.requiredField ??
    '{limit} is required'
  ).replace('{limit}', label);
