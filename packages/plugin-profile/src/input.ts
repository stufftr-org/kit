/** The field's contract (#559): its value and its static input (options), as JSON Schema */

import type { JsonSchema } from '@stufftr/plugins/types';

/** People (`p` tags), with their roles */
export const profileInput: JsonSchema = {
  type: 'object',
  properties: {
    value: {
      anyOf: [
        {
          type: 'object',
          properties: {
            pubkey: {
              type: 'string',
            },
            relay: {
              type: 'string',
            },
            role: {
              type: 'string',
            },
          },
        },
        {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              pubkey: {
                type: 'string',
              },
              relay: {
                type: 'string',
              },
              role: {
                type: 'string',
              },
            },
          },
        },
      ],
    },
    roles: {
      type: 'array',
      items: {
        type: 'string',
      },
    },
    max: {
      type: 'integer',
    },
    searchRelays: {
      type: 'array',
      items: {
        type: 'string',
      },
    },
  },
};
