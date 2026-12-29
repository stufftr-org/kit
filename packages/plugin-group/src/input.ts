/** The field's contract (#559): its value and its static input (options), as JSON Schema */

import type { JsonSchema } from '@stufftr/plugins/types';

/** An object of the group's fields, or a list of them */
export const groupInput: JsonSchema = {
  type: 'object',
  description: 'A field made of fields: one object, or a list of rows (an array `schema`)',
  additionalProperties: false,
  properties: {
    value: {
      anyOf: [{ type: 'object' }, { type: 'array', items: { type: 'object' } }],
    },
    // Format 2 (#698 removes it): in a manifest's body, a group's fields are its children
    fields: {
      type: 'array',
      description: "The group's fields, written like a manifest's (`mapTo` optional)",
      items: { type: 'object' },
      minItems: 1,
    },
  },
};
