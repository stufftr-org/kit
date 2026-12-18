/**
 * The wiki package's part of the manifest format (#651): `wikiConfig`, checked when a manifest
 * loads (`registerManifestPart`). Its templates make the page's title and d-tag, so a broken
 * `wikiConfig` keeps a composer from publishing. Derived links need an `id`: manifests extending
 * this one replace them by id. Templates are `{ pattern, mode }` (#698). A link's `url` pattern is a web link (`http://` or `https://`): a manifest
 * from a relay can't make pages show `javascript:` or `data:` links (`linkFromTemplate` checks the
 * filled-in link too).
 */

import type { JsonSchema } from '@stufftr/core/helpers/jsonSchema';
import { registerManifestPart } from '@stufftr/manifest/loader';
import { TEMPLATE_SCHEMA } from '@stufftr/manifest/template';

export const WIKI_CONFIG_SCHEMA: JsonSchema = {
  type: 'object',
  properties: {
    titleTemplate: TEMPLATE_SCHEMA,
    dTagTemplate: TEMPLATE_SCHEMA,
    links: {
      type: 'array',
      items: {
        type: 'object',
        required: ['id', 'label', 'url'],
        properties: {
          id: { type: 'string', minLength: 1 },
          label: { type: 'string' },
          url: {
            ...TEMPLATE_SCHEMA,
            properties: {
              ...TEMPLATE_SCHEMA.properties,
              pattern: { type: 'string', pattern: '^https?://' },
            },
          },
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
