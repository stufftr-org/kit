/**
 * @stufftr/map - A place's wiki page on Nostr (kind 30818), found by any of the place's ids
 */

import { fetchEvents } from '@stufftr/signer';
import { type MapItem, placeIds, wikiPageOf } from './mapItem';

/** The page's address (`30818:<pubkey>:<d-tag>`): the item's own, else the newest with its ids */
export async function findPlacePage(item: MapItem, relays?: string[]): Promise<string | undefined> {
  const own = wikiPageOf(item);
  if (own) return own;
  const ids = placeIds(item);
  if (ids.length === 0) return undefined;
  const pages = await fetchEvents({ kinds: [30818], '#i': ids, limit: 20 }, relays, {
    waitForAll: true,
  }).catch(() => []);
  const [newest] = [...pages].sort((a, b) => b.created_at - a.created_at);
  const dTag = newest?.tags.find((t) => t[0] === 'd')?.[1];
  return newest && dTag ? `30818:${newest.pubkey}:${dTag}` : undefined;
}
