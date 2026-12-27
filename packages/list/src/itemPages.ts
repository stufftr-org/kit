/**
 * @stufftr/list - which items are one place
 *
 * A place can be saved by its wiki page, its OpenStreetMap id or its Google id, whichever the user
 * had. The page's `i` tags name the ids that belong together, so with it such items are one.
 */

import { tagValue } from '@stufftr/core/nostr/tags';
import { normalizePlaceId } from '@stufftr/map';
import { DEFAULT_RELAYS, type FetchFilter, fetchEvents } from '@stufftr/signer';
import { type ListEvent, type ListItem, WIKI_KIND } from './types';

/** Ids of one place each; `geo:` on a page is an area, shared by its neighbours */
const PLACE_ID = /^(osm|gplace|gcid):/;

const pageIds = (page: ListEvent): string[] =>
  page.tags.flatMap(([tag, value]) =>
    tag === 'i' && value && PLACE_ID.test(value) ? [normalizePlaceId(value)] : []
  );

/** The d-tag of a wiki entity address (`30818:<pubkey>:<d-tag>`) */
const wikiDTag = (item: ListItem): string | undefined => {
  const [, kind, dTag] = (item.tag === 'a' && /^(\d+):[^:]*:(.+)$/.exec(item.value)) || [];
  return Number(kind) === WIKI_KIND ? dTag : undefined;
};

const pageKey = (dTag: string): string => `${WIKI_KIND}::${dTag}`;

/** The pages among `pages` about an item: the entity's versions, or those with the place's id */
export function pagesOfItem(item: ListItem, pages: readonly ListEvent[]): ListEvent[] {
  const dTag = wikiDTag(item);
  const id = item.tag === 'i' ? normalizePlaceId(item.value) : undefined;
  if (!dTag && !(id && PLACE_ID.test(id))) return [];
  return pages.filter(
    (page) =>
      page.kind === WIKI_KIND &&
      (dTag ? tagValue(page.tags, 'd') === dTag : !!id && pageIds(page).includes(id))
  );
}

/** What an item is known by: its own value, and what the pages about it say */
export function itemKeys(item: ListItem, pages: readonly ListEvent[] = []): string[] {
  const dTag = wikiDTag(item);
  const own = dTag ? pageKey(dTag) : item.tag === 'i' ? normalizePlaceId(item.value) : item.value;
  const said = pagesOfItem(item, pages).flatMap((page) => [
    pageKey(tagValue(page.tags, 'd') ?? ''),
    ...pageIds(page),
  ]);
  return [own, ...said];
}

/** The filters for the wiki pages of `items`: by d-tag, and by the places' ids */
export function pageFilters(items: readonly ListItem[]): FetchFilter[] {
  const dTags = [...new Set(items.flatMap((item) => wikiDTag(item) ?? []))];
  const ids = items.flatMap((item) =>
    item.tag === 'i' && PLACE_ID.test(item.value) ? [item.value, normalizePlaceId(item.value)] : []
  );
  return [
    ...(dTags.length > 0 ? [{ kinds: [WIKI_KIND], '#d': dTags }] : []),
    ...(ids.length > 0 ? [{ kinds: [WIKI_KIND], '#i': [...new Set(ids)] }] : []),
  ];
}

/** The wiki pages of `items`, for `sameItem`; none when they can't be read */
export async function fetchItemPages(
  items: readonly ListItem[],
  relays: string[] = DEFAULT_RELAYS
): Promise<ListEvent[]> {
  const filters = pageFilters(items);
  if (filters.length === 0) return [];
  return fetchEvents(filters, relays, { waitForAll: true }).catch(() => []);
}
