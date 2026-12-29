/** A user's newest list of a kind (their relays, their media servers), looked up once per session */

import { newestOf } from '@stufftr/core/helpers/compare';
import { fetchEvents } from './fetch';
import type { SignedEvent } from './index';

/** Relays that index user metadata: profiles (kind 0) and NIP-65 relay lists (kind 10002) */
export const INDEXER_RELAYS = ['wss://purplepag.es'];

// Module state: one lookup per user, kind and relays; one that found nothing is forgotten
const cache = new Map<string, Promise<SignedEvent | undefined>>();

/**
 * `pubkey`'s newest event of a replaceable `kind`, from `relays` and the indexers. It waits for
 * the other relays too: the first answer may be an old list, and would stand until the page
 * reloads (#767). A lookup that found none is tried again next time
 */
export function cachedNewestList(
  pubkey: string,
  kind: number,
  relays: readonly string[]
): Promise<SignedEvent | undefined> {
  const key = `${kind}|${pubkey}|${relays.join(',')}`;
  const cached = cache.get(key);
  if (cached) return cached;
  const forget = (): undefined => {
    cache.delete(key);
  };
  const lookup = fetchEvents(
    { authors: [pubkey], kinds: [kind] },
    [...new Set([...relays, ...INDEXER_RELAYS])],
    { waitForAll: true }
  ).then((events) => newestOf(events.filter((e) => e.kind === kind)) ?? forget(), forget);
  cache.set(key, lookup);
  return lookup;
}

/** @internal for tests */
export function clearListCache(): void {
  cache.clear();
}
