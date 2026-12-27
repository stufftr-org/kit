/**
 * Where <str-post-feed> reads from: explicit relays, else the default relays
 * right away and, once looked up, the authors' NIP-65 relays as well, so the
 * relay list lookup doesn't hold up the first events.
 */

import { fetchSpaceEvents, isProtected, type ReadPlace, spaceOf } from '@stufftr/local/private';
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

/** Above this many authors, the feed skips per-author relay list lookups */
export const MAX_AUTHOR_RELAY_LOOKUPS = 10;

export interface FeedFetchOptions {
  /** Explicit relays: only these are read */
  relays?: string[];
  authors?: string[];
  /** Which places it reads; default all. Without `nostr` no relay is asked */
  from?: readonly ReadPlace[];
  onUpdate: (events: SignedEvent[]) => void;
}

/** The authors' relays plus defaults, unless there are none or too many authors to look up */
const lookUpAuthorRelays = (authors: string[] = []): Promise<string[] | undefined> =>
  authors.length === 0 || authors.length > MAX_AUTHOR_RELAY_LOOKUPS
    ? Promise.resolve(undefined)
    : fetchUserRelays(authors).catch(() => undefined);

/** Whether a post is from one of these places; a public one is from the relays */
const isFrom = (event: SignedEvent, places: readonly ReadPlace[]): boolean =>
  !isProtected(event) || places.includes(spaceOf(event.id)?.own ? 'private' : 'community');

/**
 * The feed's events, newest first, reported through `onUpdate` as they arrive;
 * `readRelays` are the relays to read related events (comments, profiles) from.
 */
export async function fetchFeedEvents(
  filters: FetchFilter | FetchFilter[],
  options: FeedFetchOptions
): Promise<{ events: SignedEvent[]; readRelays?: string[] }> {
  const { relays, authors, from } = options;
  if (from && !from.includes('nostr')) {
    return { events: await fetchSpaceEvents(filters, from), readRelays: relays };
  }
  // Read sources answer beside the relays: what is private, and not asked for, is left out
  const allowed = (events: SignedEvent[]) =>
    !from ? events : events.filter((event) => isFrom(event, from));
  const onUpdate = (events: SignedEvent[]) => options.onUpdate(allowed(events));
  if (relays) {
    const events = await fetchEvents(filters, relays, { onUpdate });
    return { events: allowed(events), readRelays: relays };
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
  return { events: allowed(merge(fromAuthorRelays)), readRelays };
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
