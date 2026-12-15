/**
 * @stufftr/manifest/manifestSchema - The JSON Schema of a manifest's core keys (format 2)
 *
 * Only the keys this package owns; a package that owns others (`wikiConfig`, `lists`) checks them
 * itself (`registerManifestPart`). Unknown keys are allowed and kept. Part of the format spec (#560).
 */

import { CUSTOM_PLACE_PATTERN, PLACES } from './actionTypes';
import { UNSAFE_PATH_PATTERN, UNSAFE_SEGMENTS } from './objectPath';
import { BASE_FIELD_TYPES } from './types';

const target = {
  type: 'object',
  required: ['kind', 'target'],
  properties: {
    kind: { type: 'integer', minimum: 0 },
    target: { enum: ['content', 'tag', 'table'] },
    tagName: { type: 'string', minLength: 1 },
    // No `__proto__`, `constructor` or `prototype` segment (`objectPath`)
    path: { type: 'string', minLength: 1, not: { pattern: UNSAFE_PATH_PATTERN } },
    tagExtra: { type: 'array', items: { type: 'string' } },
  },
};

const text = { type: 'string' };

const rule = {
  type: 'object',
  required: ['id', 'check'],
  properties: {
    id: { type: 'string', minLength: 1 },
    check: true,
    metadata: { type: 'object', properties: { message: text } },
  },
};

const aggregation = {
  type: 'object',
  required: ['as'],
  properties: {
    as: { type: 'string', minLength: 1 },
    op: { enum: ['count', 'sum', 'mean', 'median', 'min', 'max', 'distinct'] },
    field: { type: 'string', minLength: 1 },
    fields: {
      type: 'array',
      items: {
        type: 'object',
        required: ['manifest', 'field'],
        properties: { manifest: text, field: text, weight: { type: 'number' } },
      },
    },
    normalize: { type: 'boolean' },
    groupBy: text,
    formula: true,
  },
  oneOf: [{ required: ['op'] }, { required: ['formula'] }],
};

const eventContract = {
  type: 'object',
  required: ['kind'],
  properties: {
    kind: { type: 'integer', minimum: 0 },
    requiredTags: { type: 'array', items: text },
  },
};

const action = {
  type: 'object',
  required: ['id', 'action'],
  properties: {
    id: { type: 'string', minLength: 1 },
    action: { type: 'string', minLength: 1 },
    trigger: {
      enum: ['beforePublish', 'afterPublish', 'input', 'paste', 'drop', 'completion', 'resolve'],
    },
    // A known place, or a component's own `<prefix>:<name>` (#645)
    place: { anyOf: [{ enum: [...PLACES] }, { type: 'string', pattern: CUSTOM_PLACE_PATTERN }] },
    input: { type: 'object' },
    output: {
      type: 'object',
      required: ['events'],
      properties: { events: { type: 'array', items: eventContract } },
    },
    metadata: { type: 'object', properties: { label: text, description: text } },
  },
};

/** How deep groups may hold groups */
const GROUP_DEPTH = 3;

/** A field's keys; a group's own fields (`input.fields`) are checked as fields too */
const fieldKeys = (depth = GROUP_DEPTH): Record<string, unknown> => ({
  type: 'object',
  // `type`, or the value's schema (`input.value.schema`)
  anyOf: [
    { required: ['type'] },
    {
      required: ['input'],
      properties: {
        input: {
          required: ['value'],
          properties: { value: { required: ['schema'] } },
        },
      },
    },
  ],
  properties: {
    // `constants` is how rules read the manifest's constants (`{ "var": "constants.x" }`)
    id: { type: 'string', minLength: 1, not: { enum: ['constants', ...UNSAFE_SEGMENTS] } },
    // One value, or a list of them (`string[]`)
    type: { enum: [...BASE_FIELD_TYPES, ...BASE_FIELD_TYPES.map((t) => `${t}[]`)] },
    uiPlugin: { type: 'string', minLength: 1 },
    input: {
      type: 'object',
      properties: {
        value: { type: 'object', properties: { schema: { type: ['object', 'boolean'] } } },
        options: {
          type: 'array',
          items: { anyOf: [text, { type: 'object', required: ['value'] }] },
        },
      },
    },
    mapTo: { type: 'array', minItems: 1, items: target },
    mapBehavior: { enum: ['first-active', 'all-active'] },
    required: { type: 'boolean' },
    metadata: {
      type: 'object',
      properties: {
        label: text,
        placeholder: text,
        description: text,
        share: { enum: ['text', 'url'] },
      },
    },
    // Each a fixed value, or a JSON Logic rule (#558)
    visibility: {
      type: 'object',
      properties: {
        edit: { anyOf: [{ enum: ['visible', 'hidden', 'readonly'] }, { type: 'object' }] },
        view: { anyOf: [{ enum: ['visible', 'hidden'] }, { type: 'object' }] },
      },
    },
    // `null` in a child manifest clears the parent's (`extends`)
    attachTo: { anyOf: [text, { type: 'null' }] },
    rules: { type: 'array', items: rule },
  },
  // A group (#558): an object, or a list of them, made of the fields in its `input`
  ...(depth > 0
    ? {
        if: { properties: { uiPlugin: { const: 'group' } }, required: ['uiPlugin'] },
        // biome-ignore lint/suspicious/noThenProperty: a JSON Schema keyword
        then: {
          required: ['input'],
          properties: {
            type: { enum: ['object', 'object[]'] },
            input: {
              required: ['fields'],
              properties: {
                fields: {
                  type: 'array',
                  minItems: 1,
                  items: { ...fieldKeys(depth - 1), required: ['id', 'uiPlugin'] },
                },
              },
            },
          },
        },
      }
    : {}),
});

export const MANIFEST_SCHEMA = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  type: 'object',
  required: ['format', 'id', 'version', 'fields'],
  properties: {
    format: { const: 2 },
    id: { type: 'string', minLength: 1 },
    version: { type: 'string', minLength: 1 },
    extends: { anyOf: [text, { type: 'array', items: text }] },
    linkManifest: { type: 'boolean' },
    alt: text,
    constants: { type: 'object' },
    rules: { type: 'array', items: rule },
    actions: { type: 'array', items: action },
    publishFormats: {
      type: 'array',
      items: {
        type: 'object',
        required: ['id', 'label', 'kinds'],
        properties: {
          id: text,
          label: text,
          description: text,
          kinds: { type: 'array', items: { type: 'integer', minimum: 0 } },
          default: { type: 'boolean' },
          userSelectable: { type: 'boolean' },
          alt: text,
        },
      },
    },
    fields: {
      type: 'array',
      items: { ...fieldKeys(), required: ['id', 'uiPlugin', 'mapTo'] },
    },
    view: {
      type: 'object',
      properties: {
        layout: { enum: ['list', 'cards'] },
        order: { type: 'array', items: text },
        sections: {
          type: 'array',
          items: {
            type: 'object',
            required: ['id', 'label'],
            properties: {
              id: { type: 'string', minLength: 1 },
              label: text,
              aggregate: { type: 'array', items: aggregation },
            },
          },
        },
      },
    },
    metadata: { type: 'object' },
  },
} as const;

type Schema = Record<string, unknown>;

/**
 * The schema of a manifest that `extends` others, before they're merged in: each field only
 * needs its `id`, the rest may come from the parent (`fields` too may be left out). The merged
 * manifest is checked against `MANIFEST_SCHEMA` (#651).
 */
export function partialManifestSchema(): Schema {
  const full = MANIFEST_SCHEMA as unknown as Schema;
  const properties = full.properties as Schema;
  const fields = properties.fields as Schema;
  const { anyOf: _anyOf, ...field } = fields.items as Schema;
  return {
    ...full,
    required: ['format', 'id', 'version', 'extends'],
    properties: {
      ...properties,
      fields: { ...fields, items: { ...field, required: ['id'] } },
      publishFormats: {
        ...(properties.publishFormats as Schema),
        items: { ...((properties.publishFormats as Schema).items as Schema), required: ['id'] },
      },
    },
  };
}
