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
  },
};
