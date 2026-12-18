/** The field's contract (#559): its value and its static input (options), as JSON Schema */

import type { JsonSchema } from '@stufftr/plugins/types';

/** Links (`r` tags), shown as players, buttons or links */
export const linksInput: JsonSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    // A list (#651): links for a `string[]` field, entries for an `object[]` one
    value: {
      type: 'array',
      items: {
        anyOf: [
          {
            type: 'string',
          },
          {
            type: 'object',
          },
        ],
      },
    },
    rules: {
      type: 'array',
      items: {
        type: 'object',
      },
    },
    showUrl: {
      type: 'boolean',
    },
    layout: {
      enum: ['list', 'cards'],
    },
  },
};
