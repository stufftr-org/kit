/**
 * @stufftr/wiki/components - The wiki's components for dashboards and pages (#458), registered as
 * stubs: their elements (`/web`) load when a spec places them. `StrWikiPage`, a page;
 * `StrEntities`, wiki pages of one type linking the viewed page (#698). The parts of a wiki
 * page's spec (#698, Q12): `StrWikiHeader`, `StrWikiInfobox`, `StrWikiLinks`, `StrWikiVersions`,
 * `StrWikiSlug` (Q20) and the article field `StrWikiArticle`. Also the wiki's
 * post type for pages without one, its reader of pages (every author's version) and its publisher
 * (a page's Djot content) with its check (a new page's d not taken, Q23).
 */

import { registerKindPostType } from '@stufftr/manifest/kindPostTypes';
import { listElementSource } from '@stufftr/manifest/listFilters';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import { registerComponent, strictInput } from '@stufftr/plugins/components';
import {
  filtersInput,
  lockFilters,
  manifestRelays,
  place,
  text,
  texts,
} from '@stufftr/plugins/contractSchemas';
import { registerField } from '@stufftr/plugins/fields';
import { registerKindPublisher } from '@stufftr/plugins/kindPublishers';
import { registerKindReader } from '@stufftr/plugins/kindReaders';
import { LIST_VERSION, registerListMigration } from '@stufftr/plugins/listMigration';
import { STANDARD_WIKI_ENVELOPE, WIKI_KIND, wikiEventToManifestData } from './nip54';
import { defaultResolver, type WikiEvent } from './resolver';
import { WIKI_ARTICLE_FIELD } from './wikiArticleField';
import { wikiPageAt } from './wikiPageAt';
import { wikiPageCheck } from './wikiPageCheck';
import { publishedWikiPage } from './wikiPublisher';

// Wiki pages without a post type of their own are drawn with it (#698)
registerKindPostType(STANDARD_WIKI_ENVELOPE);

// A wiki page where StrPost shows it: every author's version of its d-tag, the resolver's pick,
// its values from its table and tags
registerKindReader<WikiEvent>({
  id: 'wiki',
  kinds: [WIKI_KIND],
  versions: async (address, relays) => (await wikiPageAt(address, relays)).events,
  pick: (events) => defaultResolver(events) ?? undefined,
  values: (event, post) => wikiEventToManifestData(event, post as NostrPostManifest),
});

// A wiki page as published: `publishPost`'s event with the page's Djot content (Q20 on #698);
// a new page whose d another entity has is refused (Q23)
registerKindPublisher({
  id: 'wiki',
  kinds: [WIKI_KIND],
  adjust: publishedWikiPage,
  check: wikiPageCheck(),
});

// The parts of a wiki page's spec, each reading the page at /host/event/address
const page = {
  address: {
    ...text,
    description: "The page: any version's address, on a page /host/event/address",
  },
  relays: { ...texts, description: 'Relay URLs it reads the page from' },
};

registerComponent({
  id: 'str-wiki-header',
  tagName: 'str-wiki-header',
  load: () => import('./web/wikiHeader'),
  input: strictInput(
    { ...page, hideMenu: { type: 'boolean', description: 'true: leaves out the "⋯" menu' } },
    { description: "A wiki page's heading: its title, its authors, its actions and menu" }
  ),
  viewOnly: true,
});

registerComponent({
  id: 'str-wiki-infobox',
  tagName: 'str-wiki-infobox',
  load: () => import('./web/wikiInfobox'),
  // The fields it shows are its children
  slots: ['default'],
  input: strictInput(
    {},
    { description: "A wiki page's infobox: its children's fields as rows beside the article" }
  ),
});

registerComponent({
  id: 'str-wiki-links',
  tagName: 'str-wiki-links',
  load: () => import('./web/wikiLinks'),
  input: strictInput(page, {
    description: "A wiki page's links to other places, and who its data comes from",
  }),
  viewOnly: true,
});

// In edit mode too: the edit can start from any version (Q20 on #698)
registerComponent({
  id: 'str-wiki-versions',
  tagName: 'str-wiki-versions',
  load: () => import('./web/wikiVersions'),
  input: strictInput(page, {
    description:
      "A wiki page's versions by every author, and all it contains; in edit mode, the one to start from",
  }),
});

// A new page's slug, while composing: free or taken, and the detail that tells entities apart
registerComponent({
  id: 'str-wiki-slug',
  tagName: 'str-wiki-slug',
  load: () => import('./web/wikiSlug'),
  input: strictInput(
    { relays: { ...texts, description: 'Relay URLs it looks for pages with the same slug on' } },
    {
      description:
        "A new wiki page's slug while composing: free or taken, and a detail that tells pages apart",
    }
  ),
});

// The article: the page's text, without a label in view mode
registerField({ ...WIKI_ARTICLE_FIELD, load: () => import('./web/wikiArticle') });

registerComponent({
  id: 'str-wiki-page',
  tagName: 'str-wiki-page',
  load: () => import('./web/wikiPage'),
  input: strictInput(
    {
      address: { type: 'string', description: '30818:<pubkey>:<d-tag>' },
      entityId: { type: 'string', description: "The page's d-tag, by any author" },
      relays: {
        type: 'array',
        items: { type: 'string' },
        description: 'Relay URLs it reads the page from',
      },
      manifestRelays,
    },
    { description: "A wiki page (NIP-54) by its address or d-tag, with every author's version" }
  ),
});

registerListMigration('StrEntities');
registerComponent({
  id: 'str-entities',
  version: LIST_VERSION,
  tagName: 'str-entity-list',
  load: () => import('./web/entityList'),
  viewOnly: true,
  input: strictInput(
    {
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
      filters: filtersInput(),
      place,
      limit: {
        type: 'integer',
        minimum: 1,
        maximum: 500,
        description: 'How many pages it asks the relays for',
      },
      relays: { ...texts, description: 'Relay URLs it reads from' },
      manifestRelays,
      lockFilters,
    },
    { description: 'Wiki pages of one type linking the viewed page, e.g. the beers of a brewery' }
  ),
  properties: ({ filters, links, kind, role, ...input }) => ({
    ...input,
    ...(role === undefined ? {} : { roleField: role }),
    ...(kind === undefined ? {} : { kind }),
    links,
    filterBar: true,
    kinds: [typeof kind === 'number' ? kind : WIKI_KIND],
    ...listElementSource({ filters, links }),
  }),
});
