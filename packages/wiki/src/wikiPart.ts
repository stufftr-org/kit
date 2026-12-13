/**
 * The wiki package's part of the manifest format (#651): `wikiConfig`, checked when a manifest
 * loads (`registerManifestPart`). Its templates make the page's title and d-tag, so a broken
 * `wikiConfig` keeps a composer from publishing. Derived links need an `id`: manifests extending
 * this one replace them by id.
 */

import type { JsonSchema } from '@stufftr/core/helpers/jsonSchema';
import { registerManifestPart } from '@stufftr/manifest/loader';

export const WIKI_CONFIG_SCHEMA: JsonSchema = {
  type: 'object',
  properties: {
    titleTemplate: { type: 'string', minLength: 1 },
    dTagTemplate: { type: 'string', minLength: 1 },
    links: {
      type: 'array',
      items: {
        type: 'object',
        required: ['id', 'label', 'url'],
        properties: {
          id: { type: 'string', minLength: 1 },
          label: { type: 'string' },
          url: { type: 'string', minLength: 1 },
          when: {
            type: 'object',
            required: ['field', 'equals'],
            properties: { field: { type: 'string' }, equals: { type: 'string' } },
          },
        },
      },
    },
    lead: { type: 'array', items: { type: 'string' } },
  },
};

registerManifestPart({ id: 'wiki', keys: { wikiConfig: WIKI_CONFIG_SCHEMA } });
