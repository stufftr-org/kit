/**
 * The list package's part of the manifest format (#651): `lists` and `listType`, checked when a
 * manifest loads (`registerManifestPart`). They name the lists people save posts to, not what a
 * post's events hold, so a broken one doesn't keep a composer from publishing.
 */

import type { JsonSchema } from '@stufftr/core/helpers/jsonSchema';
import { registerManifestPart } from '@stufftr/manifest/loader';

export const LIST_KEYS_SCHEMA: Readonly<Record<string, JsonSchema>> = {
  lists: {
    type: 'array',
    items: {
      type: 'object',
      required: ['id', 'label'],
      properties: {
        id: { type: 'string', minLength: 1 },
        label: { type: 'string' },
        dTag: { type: 'string', minLength: 1 },
      },
    },
  },
  listType: { type: 'string', minLength: 1 },
};

registerManifestPart({ id: 'list', keys: LIST_KEYS_SCHEMA, severity: 'presentation' });
