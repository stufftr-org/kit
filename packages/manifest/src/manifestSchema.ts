/**
 * @stufftr/manifest/manifestSchema - The JSON Schema of a manifest's core keys (format 2)
 *
 * Only the keys this package owns; a package that owns others (`wikiConfig`, `lists`) checks them
 * itself (`registerManifestPart`). Unknown keys are allowed and kept. Part of the format spec (#560).
 */

const target = {
  type: 'object',
  required: ['kind', 'target'],
  properties: {
    kind: { type: 'integer', minimum: 0 },
    target: { enum: ['content', 'tag', 'table'] },
    tagName: { type: 'string', minLength: 1 },
    path: { type: 'string', minLength: 1 },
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
    place: {
      enum: [
        'field-toolbar',
        'event-header',
        'event-menu',
        'composer-menu',
        'message-menu',
        'entity-create',
      ],
    },
    input: { type: 'object' },
    output: {
      type: 'object',
      required: ['events'],
      properties: { events: { type: 'array', items: eventContract } },
    },
    metadata: { type: 'object', properties: { label: text, description: text } },
  },
};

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
      items: {
        type: 'object',
        required: ['id', 'uiPlugin', 'mapTo'],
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
          id: { type: 'string', minLength: 1 },
          type: {
            enum: [
              'string',
              'number',
              'boolean',
              'enum',
              'geo',
              'ref',
              'date',
              'profile',
              'object',
            ],
          },
          uiPlugin: { type: 'string', minLength: 1 },
          input: {
            type: 'object',
            properties: {
              value: { type: 'object', properties: { schema: { type: ['object', 'boolean'] } } },
              options: {
                type: 'array',
                items: { anyOf: [text, { type: 'object', required: ['value'] }] },
              },
              multiple: { type: 'boolean' },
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
          visibility: { type: 'object' },
          attachTo: text,
          rules: { type: 'array', items: rule },
        },
      },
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
