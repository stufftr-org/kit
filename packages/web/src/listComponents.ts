/**
 * @stufftr/web/listComponents - The lists of posts as components for dashboards: `StrFeed` and
 * `StrGallery`, registered as stubs with the others of `@stufftr/web/components`.
 */

import { listElementSource } from '@stufftr/manifest/listFilters';
import { registerComponent, strictInput } from '@stufftr/plugins/components';
import {
  flag,
  listSourceInput,
  manifestRelays,
  previewSizeInput,
  text,
  texts,
} from '@stufftr/plugins/contractSchemas';
import { LIST_VERSION, registerListMigration } from '@stufftr/plugins/listMigration';
import { previewLayout } from './previewLayout';

const manifest = { type: 'string', description: "A published manifest's address (30078:…)" };
/** A feed's or gallery's element properties: format 2's section keys as relay filters, the bar */
const feedProperties = ({
  filters,
  place,
  postType: type,
  manifests: ids,
  links: linked,
  manifest: manifestRef,
  itemHide,
  itemWidth,
  itemHeight,
  ...input
}: Record<string, unknown>): Record<string, unknown> => ({
  ...input,
  filterBar: true,
  // Fields its posts don't draw, e.g. what the page around the list already shows (Q12, #698)
  ...(itemHide === undefined ? {} : { excludeFields: itemHide }),
  ...listElementSource({ filters, postType: type, manifests: ids, links: linked }),
  ...(place === undefined ? {} : { place }),
  // Its posts in boxes of this size, pressed to open in full (#801)
  ...(typeof itemHeight === 'number'
    ? { layout: previewLayout({ height: itemHeight, width: itemWidth as number | undefined }) }
    : {}),
  // The manifest its posts are shown with: the post type's
  ...(typeof type === 'string' ? { manifestRef: type } : {}),
  ...(manifestRef === undefined ? {} : { manifestRef }),
});

/** A feed's and a gallery's inputs: a list's source, and posts by id, text and time */
const listInput = {
  ...listSourceInput,
  replies: {
    ...flag,
    description:
      'true: answers to posts that aren’t in the list too (default false; a list that asks for the answers to something, by `links`, `ids`, `#e` or `#a`, shows them anyway)',
  },
  ids: { ...texts, description: 'Event ids: only these posts' },
  search: { ...text, description: 'Posts with this text (NIP-50 search, on relays that offer it)' },
  since: { type: 'integer', description: 'Posts from this time on (Unix seconds)' },
  until: { type: 'integer', description: 'Posts up to this time (Unix seconds)' },
  limit: {
    type: 'integer',
    minimum: 1,
    maximum: 500,
    description: 'How many posts it asks the relays for',
  },
  manifest: {
    ...manifest,
    description: "The manifest its posts are drawn with: a published manifest's address (30078:…)",
  },
};

registerListMigration('StrFeed');
registerComponent({
  id: 'str-feed',
  version: LIST_VERSION,
  tagName: 'str-post-feed',
  load: () => Promise.all([import('./feed'), import('./postPreviews')]),
  input: strictInput(
    {
      ...listInput,
      commentsEnabled: {
        ...flag,
        description: "false: its posts don't show comments or a reply form (default true)",
      },
      reactionsEnabled: {
        ...flag,
        description: "false: its posts don't show reactions (default true)",
      },
      manifestRelays,
      itemHide: {
        ...texts,
        description: "Field ids its posts don't draw, e.g. what the page around it already shows",
      },
      ...previewSizeInput,
    },
    { description: 'A feed of posts from the relays, filtered by type, authors, tags or links' }
  ),
  viewOnly: true,
  properties: feedProperties,
});

// The same list as str-feed, shown as its posts' photos and videos (#696)
registerListMigration('StrGallery');
registerComponent({
  id: 'str-gallery',
  version: LIST_VERSION,
  tagName: 'str-post-gallery',
  load: () => import('./gallery'),
  input: strictInput(
    {
      ...listInput,
      manifestRelays,
      self: {
        type: 'string',
        description:
          'An address or event id whose own media come first, e.g. the viewed post on an entity page (/host/event)',
      },
    },
    { description: "The same list as `StrFeed`, shown as its posts' photos and videos" }
  ),
  viewOnly: true,
  properties: feedProperties,
});
