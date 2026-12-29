/** The field's contract (#559): its value and its static input (options), as JSON Schema */

import type { JsonSchema } from '@stufftr/plugins/types';

/** Lists to save to (NIP-51) */
export const listInput: JsonSchema = {
  type: 'object',
  description: "Lists the post, or a field's wiki page, is saved to (NIP-51)",
  additionalProperties: false,
  properties: {
    value: {
      type: 'array',
      items: {
        type: 'string',
      },
    },
    saveField: {
      type: 'string',
      description: 'The field whose entity is saved, e.g. a venue',
    },
    relays: {
      description: "Relay URLs lists are read from and saved to, besides the user's own",
      type: 'array',
      items: {
        type: 'string',
      },
    },
  },
};
