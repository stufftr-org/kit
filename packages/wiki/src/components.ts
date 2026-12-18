/**
 * @stufftr/wiki/components - The wiki's components for dashboards and pages (#458), registered as
 * stubs: their elements (`/web`) load when a spec places them. `StrWikiPage`, a page;
 * `StrEntities`, wiki pages of one type linking the viewed page (#698)
 */

import { SCOPE_FILTERS } from '@stufftr/manifest/listScope';
import { registerComponent, strictInput } from '@stufftr/plugins/components';
import { entityListFilters } from './entityList';

const text = { type: 'string' };
const texts = { type: 'array', items: text };

registerComponent({
  id: 'str-wiki-page',
  tagName: 'str-wiki-view',
  load: () => import('./web/index'),
  input: strictInput({
    address: { type: 'string', description: '30818:<pubkey>:<d-tag>' },
    entityId: { type: 'string', description: "The page's d-tag, by any author" },
    hideSections: { type: 'boolean' },
    relays: { type: 'array', items: { type: 'string' } },
  }),
});

registerComponent({
  id: 'str-entities',
  tagName: 'str-entity-list',
  load: () => import('./web/entityList'),
  viewOnly: true,
  input: strictInput({
    label: { ...text, description: "The list's heading" },
    kind: { type: 'integer', minimum: 0, description: "The pages' kind (default 30818)" },
    dTagSuffix: { ...text, description: 'Only pages whose d-tag ends with it: one entity type' },
    role: {
      ...text,
      description:
        'Only pages whose infobox row of this field links the viewed page (its d-tag in links)',
    },
    links: {
      anyOf: [text, texts],
      description: 'What the pages link to, any of it: on an entity page /host/event/links',
    },
    authors: { anyOf: [text, texts], description: 'Pubkeys, or addresses of lists of people' },
    tags: {
      type: 'object',
      additionalProperties: { anyOf: [text, texts] },
      description: 'Tag values by tag name',
    },
    limit: { type: 'integer', minimum: 1, maximum: 500 },
    relays: texts,
    lockFilters: {
      anyOf: [
        { type: 'boolean' },
        { type: 'array', items: { type: 'string', enum: [...SCOPE_FILTERS] }, uniqueItems: true },
      ],
    },
  }),
  properties: ({ tags, links, kind, role, ...input }) => ({
    ...input,
    ...(role === undefined ? {} : { roleField: role }),
    ...(kind === undefined ? {} : { kind }),
    links,
    filterBar: true,
    ...entityListFilters({ links, tags, ...(typeof kind === 'number' ? { kind } : {}) }),
  }),
});
