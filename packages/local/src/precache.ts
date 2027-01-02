/**
 * Loading the user's own events ahead, so they read offline and relay health has them to compare.
 * It costs a download, so it's the app's choice (`startOfflineCache({ precache })`): which kinds,
 * and when (on wifi by default).
 *
 * Gap-free: a run records the span it loaded completely (`PrecacheCoverage`), not the newest event
 * cached (one posted today and cached on publish would hide everything before it). The next run
 * loads from now back to the end of that span, with an overlap for events signed earlier and sent
 * later (the outbox, another device offline). Each relay applies the page's limit on its own, so the
 * next page starts where the first of them stopped, not at the oldest event of all (#792). A run that stops early (page limit, relay failure)
 * doesn't move the span, so the next run tries the same stretch again.
 */

import {
  DEFAULT_RELAYS,
  type FetchFilter,
  fetchUserRelays,
  type SignedEvent,
} from '@stufftr/signer';
import { queryEach, queryOne } from './relays/quorum';
import type { EventStore } from './store';

/** The span (seconds) whose own events were all loaded: `from` to `to` */
export interface PrecacheCoverage {
  /** Older than this wasn't loaded (0: the whole history) */
  from: number;
  to: number;
}

/** How far back each run reaches into what it already loaded: two days */
export const PRECACHE_OVERLAP_SECONDS = 2 * 86400;

const PAGE_SIZE = 200;

export interface PrecacheOptions {
  /** Relays to read; default the user's NIP-65 relays and the defaults */
  relays?: string[];
  /** Only these kinds (e.g. a calendar app's); default all */
  kinds?: readonly number[];
  /** Events per page, and at most this many pages (older pages follow `until`); 200 and 3 */
  pageSize?: number;
  pages?: number;
  /** What earlier runs loaded; without it, the newest `pages × pageSize` events */
  coverage?: PrecacheCoverage;
  now?: number;
  /** One relay's events for the filters, rejecting when it doesn't answer; default `queryOne` */
  answerOf?: (relay: string, filters: FetchFilter[]) => Promise<SignedEvent[]>;
}

export interface PrecacheResult {
  /** Own events the relays returned */
  loaded: number;
  /** The span now loaded completely, to keep for the next run */
  coverage?: PrecacheCoverage;
}

/** One page's filter: the user's events of `kinds`, between `since` and `until` */
const pageFilter = (
  pubkey: string,
  limit: number,
  kinds?: readonly number[],
  since?: number,
  until?: number
): FetchFilter => ({
  authors: [pubkey],
  limit,
  ...(kinds ? { kinds: [...kinds] } : {}),
  ...(since !== undefined ? { since } : {}),
  ...(until !== undefined ? { until } : {}),
});

/**
 * The coverage after a run that stopped early: a later run moves nothing (the next one tries
 * again); a first run covers what it reached
 */
const stoppedEarly = (
  known: PrecacheCoverage | undefined,
  loaded: number,
  oldest: number,
  startedAt: number
): PrecacheCoverage | undefined =>
  known ?? (loaded > 0 ? { from: oldest, to: startedAt } : undefined);

/** One page of every relay: their events, and where each that may have older ones stopped */
const readPage = async (
  pubkey: string,
  relays: readonly string[],
  filters: FetchFilter[],
  { answerOf = queryOne, pageSize = PAGE_SIZE }: PrecacheOptions
): Promise<{ answer: SignedEvent[] | null; ends: number[] }> => {
  const ends: number[] = [];
  const answer = await queryEach(
    relays,
    async (relay) => {
      const events = (await answerOf(relay, filters)).filter((e) => e.pubkey === pubkey);
      // A full page: the relay may have older ones
      if (events.length >= pageSize) ends.push(Math.min(...events.map((e) => e.created_at)));
      return events;
    },
    { all: true }
  );
  return { answer, ends };
};

/**
 * Loads the user's own events into `store`, newest first, page by page, back to the end of
 * `coverage` (minus the overlap); returns what came and the coverage to keep
 */
export async function precacheOwnEvents(
  store: EventStore,
  pubkey: string,
  options: PrecacheOptions = {}
): Promise<PrecacheResult> {
  const relays = options.relays ?? (await fetchUserRelays(pubkey).catch(() => [...DEFAULT_RELAYS]));
  const pageSize = options.pageSize ?? PAGE_SIZE;
  const startedAt = options.now ?? Math.floor(Date.now() / 1000);
  const known = options.coverage;
  const since = known && Math.max(0, known.to - PRECACHE_OVERLAP_SECONDS);
  let until: number | undefined;
  const loaded = new Set<string>();
  let oldest = startedAt;
  for (let page = 0; page < (options.pages ?? 3); page++) {
    // Relays only (not the cache), every relay answering: too few answers can't say "nothing older"
    const filters = [pageFilter(pubkey, pageSize, options.kinds, since, until)];
    const { answer, ends } = await readPage(pubkey, relays, filters, options);
    if (answer === null) break;
    const fresh = answer.filter((e) => !loaded.has(e.id));
    for (const event of fresh.sort((a, b) => b.created_at - a.created_at)) {
      loaded.add(event.id);
      await store.publish(event);
    }
    // Short pages only: nothing older left (back to `since`, or the whole history)
    if (ends.length === 0) {
      return { loaded: loaded.size, coverage: { from: known?.from ?? 0, to: startedAt } };
    }
    oldest = Math.max(...ends);
    // That second again, as not all of it may have fitted; a page full of one second moves on
    until = oldest === until ? oldest - 1 : oldest;
  }
  return { loaded: loaded.size, coverage: stoppedEarly(known, loaded.size, oldest, startedAt) };
}
