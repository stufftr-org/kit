/**
 * A user's Blossom media servers (their kind 10063 list, BUD-03): where their uploads go, and
 * where to find a file of theirs by its hash when its URL fails.
 */

import { newestOf } from '@stufftr/core/helpers/compare';
import { BLOSSOM_SERVER_LIST_KIND, blossomServersOf } from '@stufftr/core/nostr/blossom';
import { DEFAULT_RELAYS } from './fetch';
import type { SignedEvent } from './index';
import { cachedNewestList } from './newestList';

/** The servers of the user's newest kind 10063 event, in its order; [] without one */
export const newestBlossomServers = (events: SignedEvent[]): string[] => {
  const newest = newestOf(events.filter((e) => e.kind === BLOSSOM_SERVER_LIST_KIND));
  return newest ? blossomServersOf(newest) : [];
};

/** The user's Blossom servers, in their order of preference; [] when they have no list */
export async function fetchBlossomServers(
  pubkey: string,
  relays: string[] = DEFAULT_RELAYS
): Promise<string[]> {
  const list = await cachedNewestList(pubkey, BLOSSOM_SERVER_LIST_KIND, relays);
  return list ? blossomServersOf(list) : [];
}
