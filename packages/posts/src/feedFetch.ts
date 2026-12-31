/**
 * Where <str-post-feed> reads from: explicit relays, else the default relays
 * right away and, once looked up, the authors' NIP-65 relays as well, so the
 * relay list lookup doesn't hold up the first events.
 */

import {
  DEFAULT_RELAYS,
  type FetchFilter,
  fetchEvents,
  fetchUserRelays,
  type NostrProfile,
  type SignedEvent,
} from '@stufftr/signer';
import { interactionFilters, mergeUniqueEventsById } from './feedFilters';
import { loadProfilesForEvents } from './profiles';
import { isReplyEvent } from './threads';

/** Above this many authors, the feed skips per-author relay list lookups */
export const MAX_AUTHOR_RELAY_LOOKUPS = 10;

export interface FeedFetchOptions {
  /** Explicit relays: only these are read */
  relays?: string[];
  authors?: string[];
  /**
   * The feed's posts among the events (`resolveFeed`'s `posts`): only those are given, and when
   * they leave out so many answers that fewer than the filters' `limit` are left, older ones are read
   */
  posts?: (events: readonly SignedEvent[]) => SignedEvent[];
  onUpdate: (events: SignedEvent[]) => void;
}

/** The authors' relays plus defaults, unless there are none or too many authors to look up */
const lookUpAuthorRelays = (authors: string[] = []): Promise<string[] | undefined> =>
  authors.length === 0 || authors.length > MAX_AUTHOR_RELAY_LOOKUPS
    ? Promise.resolve(undefined)
    : fetchUserRelays(authors).catch(() => undefined);

/** How often a feed asks for older events, when too many of a page were answers */
const MAX_OLDER_PAGES = 3;

/** The same filters for what is older; without those that name their posts or want only a few */
function olderPage(filters: readonly FetchFilter[], limit: number, until: number): FetchFilter[] {
  return filters
    .filter((filter) => !filter.ids && filter.limit !== undefined && filter.limit >= limit)
    .map((filter) => ({ ...filter, until: Math.min(filter.until ?? until, until) }));
}

/**
 * The feed's events, newest first, reported through `onUpdate` as they arrive;
 * `readRelays` are the relays to read related events (comments, profiles) from.
 */
export async function fetchFeedEvents(
  filters: FetchFilter | FetchFilter[],
  { posts, onUpdate, ...options }: FeedFetchOptions
): Promise<{ events: SignedEvent[]; readRelays?: string[] }> {
  if (!posts) return readFeedPage(filters, { ...options, onUpdate });
  const limit = Math.max(0, ...[filters].flat().map((filter) => filter.limit ?? 0));
  const add = (known: SignedEvent[], batch: SignedEvent[]) =>
    mergeUniqueEventsById(known, batch).sort((a, b) => b.created_at - a.created_at);

  let page = [filters].flat();
  let found: SignedEvent[] = [];
  let readRelays: string[] | undefined;
  for (let older = 0; page.length > 0 && older <= MAX_OLDER_PAGES; older++) {
    const before = found;
    const read = await readFeedPage(page, {
      ...options,
      onUpdate: (batch) => onUpdate(posts(add(before, batch))),
    });
    found = add(before, read.events);
    readRelays = read.readRelays;
    const shown = new Set(posts(found).map(({ id }) => id));
    const hasLeftOut = found.some((event) => isReplyEvent(event) && !shown.has(event.id));
    // Each relay sent its newest: down to the page's `limit`th event nothing is missing
    const last = read.events[limit - 1];
    const isDone = shown.size >= limit || !hasLeftOut || found.length === before.length;
    if (isDone || !last) break;
    page = olderPage(page, limit, last.created_at);
  }
  return { events: posts(found), readRelays };
}

/**
 * One page of the feed's events, newest first, reported through `onUpdate` as they arrive;
 * `readRelays` are the relays to read related events (comments, profiles) from.
 */
async function readFeedPage(
  filters: FetchFilter | FetchFilter[],
  { relays, authors, onUpdate }: Omit<FeedFetchOptions, 'posts'>
): Promise<{ events: SignedEvent[]; readRelays?: string[] }> {
  if (relays) {
    return { events: await fetchEvents(filters, relays, { onUpdate }), readRelays: relays };
  }
  let merged: SignedEvent[] = [];
  const merge = (batch: SignedEvent[]): SignedEvent[] => {
    merged = mergeUniqueEventsById(merged, batch).sort((a, b) => b.created_at - a.created_at);
    return merged;
  };
  const update = (batch: SignedEvent[]) => onUpdate(merge(batch));

  const authorRelays = lookUpAuthorRelays(authors);
  const fromAuthors = authorRelays.then((found) => {
    const extra = (found ?? []).filter((url) => !DEFAULT_RELAYS.includes(url));
    return extra.length > 0 ? fetchEvents(filters, extra, { onUpdate: update }) : [];
  });
  const [fromDefaults, fromAuthorRelays, readRelays] = await Promise.all([
    fetchEvents(filters, DEFAULT_RELAYS, { onUpdate: update }),
    fromAuthors,
    authorRelays,
  ]);
  merge(fromDefaults);
  return { events: merge(fromAuthorRelays), readRelays };
}

export interface FeedInteractionsOptions {
  comments?: boolean;
  reactions?: boolean;
  relays?: string[];
  /** Comments and reactions loaded before: the new ones are merged in */
  known: SignedEvent[];
  /** Posts shown besides `events` (their authors' profiles load too) */
  shown: SignedEvent[];
  profiles: Record<string, NostrProfile>;
}

/**
 * The comments and reactions of a feed's posts and the profiles of everyone in it; a part that
 * fails keeps what was known
 */
export async function fetchFeedInteractions(
  events: SignedEvent[],
  options: FeedInteractionsOptions
): Promise<{ interactionEvents: SignedEvent[]; profileMap: Record<string, NostrProfile> }> {
  const { comments, reactions, relays, known, shown, profiles } = options;
  let interactionEvents = known;
  const filters = interactionFilters(events, { comments, reactions });
  if (filters.length > 0) {
    try {
      const fetched = await fetchEvents(filters, relays, { waitForAll: true });
      interactionEvents = mergeUniqueEventsById(known, fetched);
    } catch (error) {
      console.warn('Failed to load interaction events:', error);
    }
  }
  try {
    const loaded = await loadProfilesForEvents([...shown, ...interactionEvents], profiles, relays);
    return { interactionEvents, profileMap: { ...profiles, ...loaded } };
  } catch (error) {
    console.warn('Failed to load profiles:', error);
    return { interactionEvents, profileMap: profiles };
  }
}
