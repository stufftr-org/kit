/** The field's contract (#559): its value and its static input (options), as JSON Schema */

import type { JsonSchema } from '@stufftr/plugins/types';

/** Links (`r` tags), shown as players, buttons or links */
export const linksInput: JsonSchema = {
  type: 'object',
  properties: {
    value: {
      anyOf: [
        {
          anyOf: [
            {
              type: 'string',
            },
            {
              type: 'object',
            },
          ],
        },
        {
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
      ],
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
    multiple: {
      type: 'boolean',
    },
  },
};
