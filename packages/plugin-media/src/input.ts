/** The field's contract (#559): its value and its static input (options), as JSON Schema */

import type { JsonSchema } from '@stufftr/plugins/types';

/** Photos, videos and files (URLs, `imeta` tags) */
export const mediaInput: JsonSchema = {
  type: 'object',
  description: 'Photos, videos and files, uploaded or linked (URLs, `imeta` tags)',
  additionalProperties: false,
  properties: {
    value: {
      type: 'array',
      items: {
        type: 'string',
      },
    },
    accept: {
      description: 'The MIME types it takes, e.g. `["image/*"]`',
      type: 'array',
      items: {
        type: 'string',
      },
    },
    maxSize: {
      description: 'The largest file, in bytes, after shrinking',
      type: 'number',
    },
    uploadUrl: {
      description: 'A NIP-96 endpoint tried last (default nostr.build)',
      type: 'string',
    },
    blossomServers: {
      description: "Blossom servers to upload to, after the user's own list (kind 10063)",
      type: 'array',
      items: {
        type: 'string',
      },
    },
    userServers: {
      description: "false: not the user's own Blossom servers",
      type: 'boolean',
    },
    imeta: {
      description: 'true: an `imeta` tag per file next to the mapped tag',
      type: 'boolean',
    },
    allowUrl: {
      description: "false: no input for a file's link",
      type: 'boolean',
    },
    allowUpload: {
      description: 'false: no uploading, links only',
      type: 'boolean',
    },
    urlAutoExtract: {
      description: 'Default true: photo and video links in the `attachTo` text field are added',
      type: 'boolean',
    },
    quality: {
      description:
        'How much photos are shrunk before upload, until the user picks: `low`, `mid` (default) or `full`',
      enum: ['low', 'mid', 'full'],
    },
    qualityChoice: {
      description: "false: the user can't pick the quality, it is always `quality`",
      type: 'boolean',
    },
    keepMetadata: {
      description:
        "true: keep the files' metadata, such as where a photo was taken (removed by default)",
      type: 'boolean',
    },
    uploadLater: {
      description: 'false: never offer "Upload later, on wifi" here',
      type: 'boolean',
    },
    alt: {
      description: 'true: a description input under each photo, written to its `imeta` tag',
      type: 'boolean',
    },
  },
};
