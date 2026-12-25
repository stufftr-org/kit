/** The field's contract (#559): its value, a manifest's body, as JSON Schema */

import type { JsonSchema } from '@stufftr/plugins/types';

/** A list of bodies, each a format and its spec */
export const specInput: JsonSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    value: {
      type: 'array',
      items: {
        type: 'object',
        required: ['format', 'spec'],
        properties: { format: { type: 'string' }, spec: { type: 'object' } },
      },
    },
    /**
     * In a form whose values are by element id (the manifest form, #560): each id's key in the
     * manifest, so the body is checked with the manifest's other keys
     */
    keys: { type: 'object', additionalProperties: { type: 'string' } },
    /** Where a post type placed inline is published as its own (#701; default: the user's relays) */
    relays: { type: 'array', items: { type: 'string' } },
  },
};
