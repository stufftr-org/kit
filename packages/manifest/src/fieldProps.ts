/**
 * @stufftr/manifest/fieldProps - The props every field shares (#693), as JSON Schema: its
 * contract (`type`, `schema`, `required`, `mapTo`, `mapBehavior`, `attachTo`), its texts (`label`,
 * `placeholder`, `description`, `hint`), its `checks` and its `value`. A field component's props are these
 * plus its plugin's own input (a star field's `showNumber`); the catalog of `@stufftr/render`
 * builds them from both.
 *
 * One more every field may take: `sources` (data: where the value comes from by provider → source
 * key: `{ "osm": "opening_hours" }` when an entity page is made from OpenStreetMap,
 * `{ "share": "text" }` (or `"url"`) for what's shared into the app; the reverse of `mapTo`). It
 * reaches the field list as an `input` key, where the venue plugin reads it (#698). Fields shown
 * behind a header that opens them are placed in a `StrDisclosure`, not marked on the field.
 *
 * Props a spec may bind to state (`$state`, `$bindState`, `$cond`, …) are marked `x-bindable`;
 * the contract props never are: they are plain values wherever they're written (#690).
 */

import type { JsonSchema } from '@stufftr/core/helpers/jsonSchema';
import { SAFE_PATH_PATTERN } from './objectPath';
import { BASE_FIELD_TYPES } from './types';

/** The keyword marking a prop a spec may bind to state */
export const BINDABLE = 'x-bindable';

/** Where a field's value goes in an event (`NostrTarget`) */
export const NOSTR_TARGET_SCHEMA = {
  type: 'object',
  required: ['kind', 'target'],
  additionalProperties: false,
  properties: {
    kind: { type: 'integer', minimum: 0 },
    target: { enum: ['content', 'tag', 'table'] },
    tagName: { type: 'string', minLength: 1 },
    // No `__proto__`, `constructor` or `prototype` segment (`objectPath`)
    path: { type: 'string', minLength: 1, pattern: SAFE_PATH_PATTERN },
    tagExtra: { type: 'array', items: { type: 'string' } },
    scale: { enum: ['fraction', 'stars'] },
  },
} as const;

/** Tags every event of a kind has (`FixedTag`) */
export const FIXED_TAGS_SCHEMA = {
  type: 'array',
  items: {
    type: 'object',
    required: ['kind', 'tag'],
    additionalProperties: false,
    properties: {
      kind: { type: 'integer', minimum: 0 },
      tag: { type: 'array', minItems: 2, items: { type: 'string', minLength: 1 } },
    },
  },
} as const;

const text = { type: 'string' };

/** A json-render check (`{ type, args, message }`), e.g. `{ "type": "rule", "args": { "name": … } }` */
export const CHECK_SCHEMA = {
  type: 'object',
  required: ['type'],
  additionalProperties: false,
  properties: { type: { type: 'string', minLength: 1 }, args: { type: 'object' }, message: text },
} as const;

/** The props of a field's contract: never bound to state */
export const CONTRACT_PROPS = [
  'type',
  'schema',
  'required',
  'mapTo',
  'mapBehavior',
  'attachTo',
  'output',
] as const;

/** The props every field takes, by name */
export const FIELD_PROPS: Readonly<Record<string, JsonSchema>> = {
  // One value, or a list of them (`string[]`); without it, from `schema`
  type: {
    enum: [...BASE_FIELD_TYPES, ...BASE_FIELD_TYPES.map((t) => `${t}[]`)],
    description:
      "The short form of the value's schema: one value, or a list of them (`string[]`); may be left out when `schema` says what the value is",
  },
  // The value's JSON Schema, one object (its keywords would clash with props, #690)
  schema: {
    type: ['object', 'boolean'],
    description: "The value's contract, one plain JSON Schema object (limits such as `maxItems`)",
  },
  required: {
    type: 'boolean',
    description: "true: the post can't be published without a value",
  },
  mapTo: {
    type: 'array',
    minItems: 1,
    items: NOSTR_TARGET_SCHEMA,
    description:
      'Where the value is stored in the published events: a list of places (kind, and content, a tag or a table row)',
  },
  mapBehavior: {
    enum: ['first-active', 'all-active'],
    description:
      'With several `mapTo` entries: `first-active` (default) or `all-active` (write to every published kind)',
  },
  // Another field's id: this field works on that one (hashtags from a text)
  attachTo: {
    type: 'string',
    minLength: 1,
    description:
      'Id of another field this one works on instead of showing its own input, e.g. hashtags taken from the text field',
  },
  checks: {
    type: 'array',
    items: CHECK_SCHEMA,
    description:
      'The rules whose error shows at this field: `[{ "type": "rule", "args": { "name": "…" } }]`',
  },
  label: {
    ...text,
    [BINDABLE]: true,
    description: 'Shown in composers and views; default: the field id',
  },
  placeholder: { ...text, [BINDABLE]: true, description: 'Example input shown in an empty input' },
  description: {
    ...text,
    [BINDABLE]: true,
    description: 'What the field means and where its value comes from: help text and label tooltip',
  },
  /** Short code text after the label in composers (Q39 on #691) */
  hint: {
    ...text,
    [BINDABLE]: true,
    description: 'Short code text shown after the label in composers, not in views',
  },
  sources: {
    type: 'object',
    properties: { share: { enum: ['text', 'url'] } },
    additionalProperties: { type: 'string', minLength: 1 },
    description:
      'Where the value comes from, by provider: { "osm": "opening_hours" }, { "share": "text" }',
  },
  // Bound by id inside a post; outside one (a dashboard's filter), bound with `$bindState`
  value: {
    [BINDABLE]: true,
    description:
      "The field's value; inside a post bound by the element's id, outside one (a page's filter) with `$bindState`",
  },
};

/** Whether a prop's schema lets a spec bind it to state */
export const isBindable = (schema: unknown): boolean =>
  typeof schema === 'object' &&
  schema !== null &&
  (schema as Record<string, unknown>)[BINDABLE] === true;
