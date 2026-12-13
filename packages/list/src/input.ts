/** The field's contract (#559): its value and its static input (options), as JSON Schema */

import type { JsonSchema } from '@stufftr/plugins/types';

/** Lists to save to (NIP-51) */
export const listInput: JsonSchema = {
  type: 'object',
  properties: {
    value: {
      anyOf: [
        {
          type: 'string',
        },
        {
          type: 'array',
          items: {
            type: 'string',
          },
        },
      ],
    },
    saveField: {
      type: 'string',
      description: 'The field whose entity is saved, e.g. a venue',
    },
    relays: {
      type: 'array',
      items: {
        type: 'string',
      },
    },
  },
};
