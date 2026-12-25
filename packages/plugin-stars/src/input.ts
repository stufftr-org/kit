/** The field's contract (#559): its value and its static input (options), as JSON Schema */

import type { JsonSchema } from '@stufftr/plugins/types';

/** A rating */
export const starsInput: JsonSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    value: {
      type: 'number',
    },
    step: {
      type: 'number',
    },
    showNumber: {
      type: 'boolean',
    },
  },
};
