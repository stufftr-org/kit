/** The field's contract (#559): its value and its static input (options), as JSON Schema */

import type { JsonSchema } from '@stufftr/plugins/types';

/** People (`p` tags), with their roles */
export const profileInput: JsonSchema = {
  type: 'object',
  description: 'People (`p` tags), picked by name, with their roles',
  additionalProperties: false,
  properties: {
    value: {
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
    roles: {
      description: 'Roles offered to pick, e.g. `["host", "speaker"]`',
      type: 'array',
      items: {
        type: 'string',
      },
    },
    searchRelays: {
      description: 'NIP-50 relays to search profiles on (default `DEFAULT_SEARCH_RELAYS`)',
      type: 'array',
      items: {
        type: 'string',
      },
    },
  },
};
