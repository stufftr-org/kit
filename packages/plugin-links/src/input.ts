/** The field's contract (#559): its value and its static input (options), as JSON Schema */

import type { JsonSchema } from '@stufftr/plugins/types';

/** Links (`r` tags), shown as players, buttons or links */
export const linksInput: JsonSchema = {
  type: 'object',
  description: 'Links, shown as players, buttons, QR codes or links by their rules',
  additionalProperties: false,
  properties: {
    // A list (#651): links for a `string[]` field, entries for an `object[]` one
    value: {
      type: 'array',
      items: {
        anyOf: [
          {
            type: 'string',
          },
          {
            type: 'object',
          },
        ],
      },
    },
    rules: {
      description:
        "The field's own link rules: which links show as buttons, QR codes, links or players",
      type: 'array',
      items: {
        type: 'object',
      },
    },
    showUrl: {
      description:
        "false: players without their link under them (default: the app's `configureLinks`, else shown)",
      type: 'boolean',
    },
    layout: {
      description: '`list` (default) or `cards`: each link a card',
      enum: ['list', 'cards'],
    },
  },
};
