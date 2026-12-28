/**
 * @stufftr/list - which items are one thing
 *
 * A thing can be saved by its wiki page or by any id it has (a place's on OpenStreetMap or Google, a
 * book's ISBN). The page's `i` tags name the ids that belong together, so with it such items are one.
 */

import { isWebUrl } from '@stufftr/core/helpers/url';
import { identityIds, normalizeExternalId } from '@stufftr/core/nostr/nip73';
import { tagValue } from '@stufftr/core/nostr/tags';
import { DEFAULT_RELAYS, type FetchFilter, fetchEvents } from '@stufftr/signer';
import { type ListEvent, type ListItem, WIKI_KIND } from './types';

/** Whether an item is something outside Nostr, by an id or a link */
export const isOutside = (item?: ListItem): boolean => item?.tag === 'i' || item?.tag === 'r';

/** The ids and links an item names its thing by; none that many things share, e.g. a country */
const idsOf = (item: ListItem): string[] =>
  isOutside(item)
    ? identityIds([item.value, ...(item.others ?? []).map(({ id }) => id)].map((id) => ['i', id]))
    : [];

/** The links a page has. Not among its `itemKeys`: a brewery and its pub may have the same website */
const linksOf = (page: ListEvent): string[] =>
  page.tags.flatMap(([name, link]) => (name === 'r' && link ? [link] : []));

/** The d-tag of a wiki entity address (`30818:<pubkey>:<d-tag>`) */
const wikiDTag = (item: ListItem): string | undefined => {
  const [, kind, dTag] = (item.tag === 'a' && /^(\d+):[^:]*:(.+)$/.exec(item.value)) || [];
  return Number(kind) === WIKI_KIND ? dTag : undefined;
};

const pageKey = (dTag: string): string => `${WIKI_KIND}::${dTag}`;

/** The pages among `pages` about an item: the entity's versions, or those with the item's id */
export function pagesOfItem(item: ListItem, pages: readonly ListEvent[]): ListEvent[] {
  const dTag = wikiDTag(item);
  const ids = idsOf(item);
  if (!dTag && ids.length === 0) return [];
  return pages.filter(
    (page) =>
      page.kind === WIKI_KIND &&
      (dTag
        ? tagValue(page.tags, 'd') === dTag
        : [...identityIds(page.tags), ...linksOf(page)].some((id) => ids.includes(id)))
  );
}

/** What an item is known by: its own value, and what the pages about it say */
export function itemKeys(item: ListItem, pages: readonly ListEvent[] = []): string[] {
  const dTag = wikiDTag(item);
  const own = dTag
    ? pageKey(dTag)
    : item.tag === 'i'
      ? normalizeExternalId(item.value)
      : item.value;
  const said = pagesOfItem(item, pages).flatMap((page) => [
    pageKey(tagValue(page.tags, 'd') ?? ''),
    ...identityIds(page.tags),
  ]);
  return [own, ...idsOf(item), ...said];
}

/** The filters for the wiki pages of `items`: by d-tag, and by the ids */
export function pageFilters(items: readonly ListItem[]): FetchFilter[] {
  const dTags = [...new Set(items.flatMap((item) => wikiDTag(item) ?? []))];
  const ids = items.flatMap((item) => {
    const own = idsOf(item);
    return own.length > 0 ? [item.value, ...own] : [];
  });
  const links = ids.filter(isWebUrl);
  return [
    ...(dTags.length > 0 ? [{ kinds: [WIKI_KIND], '#d': dTags }] : []),
    ...(ids.length > 0 ? [{ kinds: [WIKI_KIND], '#i': [...new Set(ids)] }] : []),
    ...(links.length > 0 ? [{ kinds: [WIKI_KIND], '#r': [...new Set(links)] }] : []),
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
