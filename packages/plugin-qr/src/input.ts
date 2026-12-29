/** The field's contract (#559): its value and its static input (options), as JSON Schema */

import type { JsonSchema } from '@stufftr/plugins/types';

/** A URI shown as a QR code */
export const qrInput: JsonSchema = {
  type: 'object',
  description: 'Links and payment URIs shown as QR codes, made on the device',
  additionalProperties: false,
  properties: {
    value: {
      type: 'array',
      items: {
        type: 'string',
      },
    },
  },
};
