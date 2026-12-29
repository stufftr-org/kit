/**
 * @stufftr/render/manifestSchema - The whole manifest format as one JSON Schema (draft 2020-12):
 * the envelope, every component of a catalog with its props, slots and events, and the actions.
 * For editors, AI agents and other languages, which read or write manifests without our code.
 *
 * It checks the shape. What needs the whole manifest is `checkManifest`'s: children that aren't
 * there, rules and fields named but missing, parents (`extends`) merged, state paths.
 */

import type { JsonSchema } from '@stufftr/core/helpers/jsonSchema';
import {
  ENVELOPE_JSON_SCHEMA,
  ENVELOPE_SCHEMA_ID,
  PARTIAL_ENVELOPE_JSON_SCHEMA,
} from '@stufftr/manifest/envelope';
import type { BuiltCatalog, CatalogEntry } from './catalog';
import { BUILT_IN_ACTIONS } from './schema';

type SchemaObject = { readonly [keyword: string]: unknown };

const isObject = (value: unknown): value is SchemaObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const ref = (name: string): SchemaObject => ({ $ref: `#/$defs/${name}` });
const text: SchemaObject = { type: 'string' };
const ids: SchemaObject = { type: 'array', items: text };

/** A value that isn't written out but worked out when drawn */
const EXPRESSION: SchemaObject = {
  type: 'object',
  description:
    'A value worked out when drawn: { "$state": "/path" }, { "$bindState": "/path" } (also written back), { "$template": "text with paths in it" }, { "$cond", "$then", "$else" }, in a repeat { "$item": "key" } or { "$index": true }',
  minProperties: 1,
  propertyNames: { pattern: '^\\$' },
};

const mapValues = (
  record: SchemaObject,
  change: (value: unknown) => unknown
): Record<string, unknown> =>
  Object.fromEntries(Object.entries(record).map(([key, value]) => [key, change(value)]));

/** The schema with an expression allowed for every value inside it, at any depth */
function withExpressions(schema: unknown): unknown {
  if (!isObject(schema)) return schema;
  const orExpression = (inner: unknown) => ({ anyOf: [withExpressions(inner), ref('expression')] });
  const alternatives = (value: unknown) =>
    Array.isArray(value) ? value.map(withExpressions) : value;
  return {
    ...schema,
    ...(isObject(schema.properties)
      ? { properties: mapValues(schema.properties, orExpression) }
      : {}),
    ...(isObject(schema.patternProperties)
      ? { patternProperties: mapValues(schema.patternProperties, orExpression) }
      : {}),
    ...(isObject(schema.items) ? { items: orExpression(schema.items) } : {}),
    ...(isObject(schema.additionalProperties)
      ? { additionalProperties: orExpression(schema.additionalProperties) }
      : {}),
    ...(schema.anyOf ? { anyOf: alternatives(schema.anyOf) } : {}),
    ...(schema.oneOf ? { oneOf: alternatives(schema.oneOf) } : {}),
    ...(schema.allOf ? { allOf: alternatives(schema.allOf) } : {}),
  };
}

/** One element of a spec, by its component */
const elementSchema = (entry: CatalogEntry): SchemaObject => {
  const named = entry.slots.filter((slot) => slot !== 'default');
  const { required, ...props } = entry.props as SchemaObject;
  return {
    type: 'object',
    title: entry.type,
    description: entry.description,
    additionalProperties: false,
    // A component with a required prop needs `props`
    required: required ? ['type', 'props'] : ['type'],
    properties: {
      type: { const: entry.type },
      props: withExpressions({ ...props, ...(required ? { required } : {}) }),
      children: ids,
      slots: {
        type: 'object',
        additionalProperties: false,
        properties: Object.fromEntries(named.map((slot) => [slot, ids])),
      },
      on: {
        type: 'object',
        additionalProperties: false,
        properties: Object.fromEntries(entry.events.map((event) => [event, ref('handlers')])),
      },
      visible: ref('condition'),
      repeat: {
        type: 'object',
        description: 'Draws the children once per item of the list at statePath',
        required: ['statePath'],
        properties: { statePath: text, key: text },
      },
      watch: {
        type: 'object',
        description: 'Runs actions when the state at a path changes',
        additionalProperties: ref('handlers'),
      },
    },
  };
};

const actionNames = (own: readonly string[]): string =>
  [...BUILT_IN_ACTIONS.map(({ name, description }) => `${name}: ${description}`), ...own].join(
    '\n'
  );

const actionSchemas = (built: BuiltCatalog): SchemaObject => {
  const own = [...built.actions];
  return {
    type: 'object',
    required: ['action'],
    properties: {
      // Not an enum: an app may register actions of its own
      action: { type: 'string', description: actionNames(own.map(([name]) => name)) },
      params: { type: 'object' },
    },
    allOf: own.map(([name, params]) => ({
      if: { properties: { action: { const: name } } },
      // biome-ignore lint/suspicious/noThenProperty: a JSON Schema keyword
      then: { properties: { params: withExpressions(params) } },
    })),
  };
};

/** The envelope with its bodies' elements checked by their component */
const wholeEnvelope = (): SchemaObject => {
  const envelope = ENVELOPE_JSON_SCHEMA as SchemaObject;
  const properties = envelope.properties as Record<string, SchemaObject>;
  const body = properties.body as SchemaObject;
  const item = body.items as SchemaObject;
  return {
    ...envelope,
    properties: {
      ...properties,
      body: {
        ...body,
        items: {
          ...item,
          properties: {
            ...(item.properties as SchemaObject),
            spec: {
              type: 'object',
              required: ['root', 'elements'],
              properties: {
                root: text,
                state: { type: 'object', description: 'Where the state starts' },
                elements: { type: 'object', additionalProperties: ref('element') },
              },
            },
          },
        },
      },
    },
  };
};

/**
 * The manifest format with the components and actions of `built`. A manifest with `extends` names
 * only what it changes, so its elements are checked no further than being objects or `null`
 */
export function manifestJsonSchema(built: BuiltCatalog): JsonSchema {
  const entries = [...built.entries.values()].sort((a, b) => a.type.localeCompare(b.type));
  const element = {
    type: 'object',
    required: ['type'],
    properties: { type: { enum: entries.map(({ type }) => type) } },
    allOf: entries.map(({ type }) => ({
      if: { properties: { type: { const: type } } },
      // biome-ignore lint/suspicious/noThenProperty: a JSON Schema keyword
      then: ref(type),
    })),
  };
  return {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    title: 'stufftr manifest',
    description: `A post type or a page (${ENVELOPE_SCHEMA_ID}). Generated from the kit's components; the guide is MANIFEST.md`,
    if: { required: ['extends'] },
    // biome-ignore lint/suspicious/noThenProperty: a JSON Schema keyword
    then: PARTIAL_ENVELOPE_JSON_SCHEMA,
    else: wholeEnvelope(),
    $defs: {
      element,
      expression: EXPRESSION,
      condition: {
        description:
          'true or false, { "$state": "/path" } with eq, neq, gt, gte, lt, lte or not, or $and, $or, or a list (all of them)',
        type: ['boolean', 'object', 'array'],
      },
      action: actionSchemas(built),
      handlers: { anyOf: [ref('action'), { type: 'array', items: ref('action') }] },
      ...Object.fromEntries(entries.map((entry) => [entry.type, elementSchema(entry)])),
    },
  };
}
