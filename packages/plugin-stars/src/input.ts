/** The field's contract (#559): its value and its static input (options), as JSON Schema */

import type { JsonSchema } from '@stufftr/plugins/types';

/** A rating */
export const starsInput: JsonSchema = {
  type: 'object',
  description: 'A rating, shown as stars',
  additionalProperties: false,
  properties: {
    value: {
      type: 'number',
    },
    step: {
      description: 'The steps of the rating, e.g. `0.5` for half stars',
      type: 'number',
    },
    showNumber: {
      description: 'true: the number next to the stars',
      type: 'boolean',
    },
  },
};
