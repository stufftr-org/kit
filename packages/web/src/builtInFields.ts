/**
 * @stufftr/web/built-in-fields - The composer's own inputs as fields with contracts (#693):
 * `text`, `textarea`, `number`, `select` and `checkbox` (`StrText`, `StrTextarea`, `StrNumber`,
 * `StrSelect`, `StrCheckbox` in a manifest's body). The composer draws them as native inputs; they have no plugin package.
 */

import { schemaObject as input } from '@stufftr/plugins/contractSchemas';
import { registerField } from '@stufftr/plugins/fields';
import type { FieldPlugin } from '@stufftr/plugins/types';

const text = { type: 'string' };

/** A field's input with what the field is */
const described = (schema: Record<string, unknown>, description: string) => ({
  ...schema,
  description,
});

// More keys than these are kept, never published: templates read them (`{style.code}`, #698)
const option = {
  type: 'object',
  required: ['value'],
  additionalProperties: true,
  properties: {
    value: { type: 'string', description: 'What is published: language-neutral' },
    label: { type: 'string', description: 'What the author sees; translations change it' },
    description: { type: 'string', description: 'Help text of the option' },
    group: { type: 'string' },
  },
};

/** Their values are what the field's type says, for filling a post in from JSON (an AI's answer) */
const jsonSchema = () => undefined;

/** The built-in inputs' fields (data only: the composer draws them) */
export const BUILT_IN_FIELDS: readonly FieldPlugin[] = [
  {
    id: 'text',
    type: 'string',
    jsonSchema,
    input: described(input({ value: text }), 'One line of text'),
  },
  // Shown as a note's text: links, media, #hashtags and mentions in place (<str-note-text>)
  {
    id: 'textarea',
    type: 'string',
    jsonSchema,
    input: described(
      input({ value: text }),
      "Several lines of text, shown as a note's text: links, media, hashtags and mentions in place"
    ),
    viewTagName: 'str-note-text',
  },
  {
    id: 'number',
    type: 'number',
    jsonSchema,
    input: described(
      input({
        value: { type: 'number' },
        step: {
          type: 'number',
          exclusiveMinimum: 0,
          description: 'The steps the value goes up and down in (`0.5`); limits are in `schema`',
        },
      }),
      'A number'
    ),
  },
  {
    id: 'select',
    type: ['enum', 'enum[]', 'string', 'string[]'],
    jsonSchema,
    input: described(
      input(
        {
          value: { anyOf: [{ type: 'string' }, { type: 'array', items: { type: 'string' } }] },
          // `{ value, label }`: values stay language-neutral, translations change labels (#24)
          options: {
            type: 'array',
            minItems: 1,
            items: option,
            description: 'The options: `{ value, label?, description? }`',
          },
        },
        ['options']
      ),
      'One option of a list, or several with an array `type`'
    ),
  },
  {
    id: 'checkbox',
    type: 'boolean',
    jsonSchema,
    input: described(input({ value: { type: 'boolean' } }), 'Yes or no'),
  },
];

for (const field of BUILT_IN_FIELDS) registerField(field);
