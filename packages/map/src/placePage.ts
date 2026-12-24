/**
 * @stufftr/map - A place's wiki page on Nostr (kind 30818), found by any of the place's ids
 */

import { newestFirst } from '@stufftr/core/helpers/compare';
import { dTagOf } from '@stufftr/core/nostr/tags';
import { fetchEvents } from '@stufftr/signer';
import { type MapItem, placeIds, placeRelays, wikiPageOf } from './mapItem';

/** The page's address (`30818:<pubkey>:<d-tag>`): the item's own, else the newest with its ids */
export async function findPlacePage(item: MapItem, relays?: string[]): Promise<string | undefined> {
  const own = wikiPageOf(item);
  if (own) return own;
  const ids = placeIds(item);
  if (ids.length === 0) return undefined;
  const pages = await fetchEvents(
    { kinds: [30818], '#i': ids, limit: 20 },
    placeRelays(item, relays),
    {
      waitForAll: true,
    }
  ).catch(() => []);
  const [newest] = [...pages].sort(newestFirst);
  const dTag = newest && dTagOf(newest);
  return newest && dTag ? `30818:${newest.pubkey}:${dTag}` : undefined;
}
