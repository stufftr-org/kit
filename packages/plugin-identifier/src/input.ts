/** The field's contract (#559): its value and its static input (options), as JSON Schema */

import type { JsonSchema } from '@stufftr/plugins/types';

/** An identifier (NIP-73 `i` tag) */
export const identifierInput: JsonSchema = {
  type: 'object',
  description: 'An identifier of a thing outside Nostr, such as an ISBN (NIP-73 `i` tag)',
  additionalProperties: false,
  properties: {
    value: {
      type: 'string',
    },
    prefix: {
      type: 'string',
      description: 'The identifier kind, e.g. isbn',
    },
  },
};
