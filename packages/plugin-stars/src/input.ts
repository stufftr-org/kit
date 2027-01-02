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

/** The name of the calculated rating: no chapter may use it as its `value` */
export const AVERAGE = 'average';

/** Points for the chapters of a text (#1045) */
export const chapterRatingsInput: JsonSchema = {
  type: 'object',
  description:
    'The points a review gives its chapters, read from the text the field is attached to (`attachTo`): a `##` heading, and `9/10` on a line under it',
  additionalProperties: false,
  required: ['chapters'],
  properties: {
    value: {
      description: 'The points by the chapters’ `value`',
      type: 'object',
      additionalProperties: { type: 'number' },
    },
    chapters: {
      description: 'What the review rates, in the order of the text',
      type: 'array',
      minItems: 1,
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['value', 'label', 'max'],
        properties: {
          value: {
            description:
              'Its name in the event, which reviews are compared by: the same in every language. Not `average`',
            type: 'string',
            pattern: `^(?!${AVERAGE}$)[a-z0-9-]+$`,
          },
          label: { description: 'Its heading in the text', type: 'string', minLength: 1 },
          max: { description: 'The most points it can get', type: 'number', exclusiveMinimum: 0 },
        },
      },
    },
  },
};
