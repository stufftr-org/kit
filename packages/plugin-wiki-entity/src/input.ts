/** The field's contract (#559): its value and its static input (options), as JSON Schema */

import type { JsonSchema } from '@stufftr/plugins/types';

/** Wiki pages (NIP-54 entities) picked by name */
export const wikiEntityInput: JsonSchema = {
  type: 'object',
  description: 'Wiki pages (NIP-54 entities) picked by name, or created with the post',
  additionalProperties: false,
  properties: {
    value: {
      type: 'array',
      items: {
        type: 'object',
      },
    },
    entityManifest: {
      description:
        'The entity type: a registered id, a 30078: address or the manifest; limits search to it and enables "+ Create"',
      anyOf: [
        {
          type: 'string',
        },
        {
          type: 'object',
        },
      ],
    },
    relays: {
      description: 'Relay URLs to search for pages',
      type: 'array',
      items: {
        type: 'string',
      },
    },
    minSearchLength: {
      description: 'How many letters before it searches (default 2)',
      type: 'integer',
    },
    emitExtraTags: {
      description: "false: don't copy the entity's `i` tags to the post",
      type: 'boolean',
    },
  },
};
