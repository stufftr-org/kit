/** The field's contract (#559): its value and its static input (options), as JSON Schema */

import type { JsonSchema } from '@stufftr/plugins/types';

/** Where to pay (a lightning address or LNURL) */
export const paymentInput: JsonSchema = {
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
    amounts: {
      type: 'array',
      items: {
        type: 'integer',
      },
      description: 'Preset amounts in sats',
    },
    multiple: {
      type: 'boolean',
    },
  },
};
