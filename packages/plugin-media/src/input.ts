/** The field's contract (#559): its value and its static input (options), as JSON Schema */

import type { JsonSchema } from '@stufftr/plugins/types';

/** Photos, videos and files (URLs, `imeta` tags) */
export const mediaInput: JsonSchema = {
  type: 'object',
  properties: {
    value: {
      anyOf: [
        {
          type: 'string',
        },
        {
          type: 'array',
          items: {
            type: 'string',
          },
        },
      ],
    },
    accept: {
      type: 'array',
      items: {
        type: 'string',
      },
    },
    maxSize: {
      type: 'number',
    },
    maxFiles: {
      type: 'integer',
    },
    uploadUrl: {
      type: 'string',
    },
    blossomServers: {
      type: 'array',
      items: {
        type: 'string',
      },
    },
    userServers: {
      type: 'boolean',
    },
    imeta: {
      type: 'boolean',
    },
    allowUrl: {
      type: 'boolean',
    },
    allowUpload: {
      type: 'boolean',
    },
    urlAutoExtract: {
      type: 'boolean',
    },
    urlAutoExtractFrom: {
      type: 'string',
    },
    quality: {
      enum: ['low', 'mid', 'full'],
    },
    qualityChoice: {
      type: 'boolean',
    },
    keepMetadata: {
      type: 'boolean',
    },
    uploadLater: {
      type: 'boolean',
    },
    alt: {
      type: 'boolean',
    },
  },
};
