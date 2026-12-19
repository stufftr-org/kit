/**
 * @stufftr/web/built-in-fields - The composer's own inputs as fields with contracts (#693):
 * `text`, `textarea`, `number`, `select` and `checkbox` (`StrText`, `StrTextarea`, `StrNumber`,
 * `StrSelect`, `StrCheckbox` in a manifest's body). The composer draws them as native inputs; they have no plugin package.
 */

import { registerField } from '@stufftr/plugins/fields';
import type { FieldPlugin, JsonSchema } from '@stufftr/plugins/types';

// More keys than these are kept, never published: templates read them (`{style.code}`, #698)
const option = {
  type: 'object',
  required: ['value'],
  additionalProperties: true,
  properties: {
    value: { type: 'string' },
    label: { type: 'string' },
    description: { type: 'string' },
    group: { type: 'string' },
  },
};

const input = (properties: Record<string, JsonSchema>, required: string[] = []): JsonSchema => ({
  type: 'object',
  additionalProperties: false,
  properties,
  ...(required.length > 0 ? { required } : {}),
});

/** The built-in inputs' fields (data only: the composer draws them) */
export const BUILT_IN_FIELDS: readonly FieldPlugin[] = [
  { id: 'text', type: 'string', input: input({ value: { type: 'string' } }) },
  // Shown as a note's text: links, media, #hashtags and mentions in place (<str-note-text>)
  {
    id: 'textarea',
    type: 'string',
    input: input({ value: { type: 'string' } }),
    viewTagName: 'str-note-text',
  },
  {
    id: 'number',
    type: 'number',
    input: input({ value: { type: 'number' }, step: { type: 'number', exclusiveMinimum: 0 } }),
  },
  {
    id: 'select',
    type: ['enum', 'enum[]', 'string', 'string[]'],
    input: input(
      {
        value: { anyOf: [{ type: 'string' }, { type: 'array', items: { type: 'string' } }] },
        // `{ value, label }`: values stay language-neutral, translations change labels (#24)
        options: { type: 'array', minItems: 1, items: option },
      },
      ['options']
    ),
  },
  { id: 'checkbox', type: 'boolean', input: input({ value: { type: 'boolean' } }) },
];

for (const field of BUILT_IN_FIELDS) registerField(field);
