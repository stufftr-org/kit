/** The field's contract (#559): its value and its static input (options), as JSON Schema */

import type { JsonSchema } from '@stufftr/plugins/types';

/** Where to pay (a lightning address or LNURL) */
export const paymentInput: JsonSchema = {
  type: 'object',
  description:
    'Ways to pay: a Lightning address, an LNURL, an npub or a Bitcoin address; the view zaps the author',
  additionalProperties: false,
  properties: {
    value: {
      type: 'array',
      items: {
        type: 'string',
      },
    },
    amounts: {
      description: 'Preset amounts in sats (default 21, 100, 1000, 5000)',
      type: 'array',
      items: {
        type: 'integer',
      },
    },
  },
};
