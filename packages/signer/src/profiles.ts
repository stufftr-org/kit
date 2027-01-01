/**
 * @stufftr/signer - User profiles (kind 0)
 *
 * One cache for every component that shows names. Lookups made in the same tick
 * (e.g. every post and comment of a feed rendering) go out as one batched request;
 * a pubkey already being fetched isn't asked for again, nor for a while one that has no profile
 * (#741).
 */

import { newestPerAddress } from '@stufftr/core/helpers/compare';
import { publicRelayUrls } from '@stufftr/core/nostr/relays';
import { DEFAULT_RELAYS, fetchEvents } from './fetch';
import type { SignedEvent } from './index';
import { INDEXER_RELAYS } from './relays';

export type NostrProfile = {
  name?: string;
  display_name?: string;
  picture?: string;
  about?: string;
  website?: string;
  nip05?: string;
  /** Lightning address (LUD-16), e.g. `alice@getalby.com` */
  lud16?: string;
  /** LNURL-pay (LUD-06) as a bech32 `lnurl…` */
  lud06?: string;
};

export type ProfileOptions = {
  /** Relays to read from; the indexer relays are always added. Default: DEFAULT_RELAYS */
  relays?: string[];
  /** Extra relays that may have the profiles, e.g. an `nprofile`'s relay hints */
  hints?: readonly string[];
  /** Asks again also when none was found a short while ago, e.g. as the user opens the person */
  again?: boolean;
};

/** At most this many relay hints are added to a request */
const MAX_RELAY_HINTS = 4;

/** Filters per REQ: relays limit how many one request may carry */
const FILTERS_PER_REQUEST = 10;

/** How long "has no profile" is believed, in ms */
const NONE_FOR_MS = 10 * 60_000;

type Batch = {
  relays: string[];
  hints: Set<string>;
  resolvers: Map<string, (profile: NostrProfile | undefined) => void>;
};

const cache = new Map<string, NostrProfile>();
const inFlight = new Map<string, Promise<NostrProfile | undefined>>();
/** People without a profile: when, and which relays were asked */
const without = new Map<string, { at: number; relays: ReadonlySet<string> }>();
/** Batches waiting for the next tick, by relay list */
const batches = new Map<string, Batch>();

/** The newest kind 0 per pubkey, parsed; malformed profiles are skipped */
export const newestProfiles = (events: readonly SignedEvent[]): Map<string, NostrProfile> => {
  const profiles = new Map<string, NostrProfile>();
  for (const event of newestPerAddress(events.filter((e) => e.kind === 0))) {
    try {
      profiles.set(event.pubkey, JSON.parse(event.content) as NostrProfile);
    } catch {
      // Ignore malformed metadata profiles
    }
  }
  return profiles;
};

type HintFilter = (hints: readonly string[]) => readonly string[];
let hintFilter: HintFilter = (hints) => hints;

/**
 * Sets which relay hints from content (a mention's `nprofile`, a payee's, an `naddr1…`'s) may be
 * used: `@stufftr/local/browser` sets the device's answers here (#705: with Ask, those of relays
 * the reader connected)
 */
export const setRelayHintFilter = (filter: HintFilter): void => {
  hintFilter = filter;
};

/** Of relay hints from content, those that may be used now: public `wss://`, and the filter's */
export const allowedRelayHints = (hints: readonly string[]): string[] => [
  ...hintFilter(publicRelayUrls(hints)),
];

/** Relays plus indexers plus up to MAX_RELAY_HINTS public `wss://` hints, without duplicates */
const requestRelays = (relays: string[], hints: Iterable<string>): string[] => {
  const base = [...new Set([...relays, ...INDEXER_RELAYS])];
  const extra = allowedRelayHints([...hints])
    .filter((url) => !base.includes(url))
    .slice(0, MAX_RELAY_HINTS);
  return [...base, ...extra];
};

/**
 * Kind 0 events of `pubkeys`. One filter per pubkey with `limit: 1`: with all pubkeys in one
 * filter, relays that keep old profile versions (purplepag.es) hit their result cap first.
 */
const fetchProfileEvents = async (
  pubkeys: readonly string[],
  relays: string[],
  onAnswered: () => void
): Promise<SignedEvent[]> => {
  const requests: Promise<SignedEvent[]>[] = [];
  for (let i = 0; i < pubkeys.length; i += FILTERS_PER_REQUEST) {
    const filters = pubkeys
      .slice(i, i + FILTERS_PER_REQUEST)
      .map((pubkey) => ({ kinds: [0], authors: [pubkey], limit: 1 }));
    requests.push(fetchEvents(filters, relays, { waitForAll: true, onAnswered }));
  }
  return (await Promise.all(requests)).flat();
};

const runBatch = async (batch: Batch) => {
  const pubkeys = [...batch.resolvers.keys()];
  const relays = requestRelays(batch.relays, batch.hints);
  let found = new Map<string, NostrProfile>();
  let isAnswered = false;
  try {
    found = newestProfiles(
      await fetchProfileEvents(pubkeys, relays, () => {
        isAnswered = true;
      })
    );
  } catch (error) {
    console.warn('Failed to load profiles:', error);
  }
  for (const [pubkey, resolve] of batch.resolvers) {
    const profile = found.get(pubkey);
    if (profile) cache.set(pubkey, profile);
    // Nobody answered (offline): a later lookup tries again at once
    else if (isAnswered) without.set(pubkey, { at: Date.now(), relays: new Set(relays) });
    inFlight.delete(pubkey);
    resolve(profile);
  }
};

/** Queue `pubkey` in the batch for `relays`, sent on the next tick */
const enqueue = (
  pubkey: string,
  relays: string[],
  hints: readonly string[]
): Promise<NostrProfile | undefined> => {
  const key = relays.join(',');
  let batch = batches.get(key);
  if (!batch) {
    const created: Batch = { relays, hints: new Set(), resolvers: new Map() };
    batches.set(key, created);
    setTimeout(() => {
      batches.delete(key);
      void runBatch(created);
    }, 0);
    batch = created;
  }
  for (const hint of hints) batch.hints.add(hint);
  const pending = batch;
  const promise = new Promise<NostrProfile | undefined>((resolve) => {
    pending.resolvers.set(pubkey, resolve);
  });
  inFlight.set(pubkey, promise);
  return promise;
};

/** A profile already loaded, without fetching */
export const getCachedProfile = (pubkey: string): NostrProfile | undefined => cache.get(pubkey);

/** Whether none was found a short while ago, on all the relays this lookup would ask */
const hasNone = (pubkey: string, relays: string[], hints: readonly string[]): boolean => {
  const none = without.get(pubkey);
  if (!none || Date.now() - none.at > NONE_FOR_MS) return false;
  return requestRelays(relays, hints).every((url) => none.relays.has(url));
};

/**
 * The profile of `pubkey` (newest kind 0), from the cache or relays; undefined if none found, which
 * is remembered for 10 minutes, unless a relay is named that wasn't asked
 */
export const fetchProfile = (
  pubkey: string,
  options: ProfileOptions = {}
): Promise<NostrProfile | undefined> => {
  const cached = cache.get(pubkey);
  if (cached) return Promise.resolve(cached);
  const pending = inFlight.get(pubkey);
  if (pending) return pending;
  const { relays = DEFAULT_RELAYS, hints = [], again } = options;
  if (!again && hasNone(pubkey, relays, hints)) return Promise.resolve(undefined);
  return enqueue(pubkey, relays, hints);
};

/** Profiles of `pubkeys` that were found, by pubkey (see fetchProfile) */
export const fetchProfiles = async (
  pubkeys: readonly string[],
  options: ProfileOptions = {}
): Promise<Map<string, NostrProfile>> => {
  const unique = [...new Set(pubkeys)].filter(Boolean);
  const profiles = await Promise.all(unique.map((pubkey) => fetchProfile(pubkey, options)));
  return new Map(
    unique.flatMap((pubkey, i) => {
      const profile = profiles[i];
      return profile ? [[pubkey, profile] as const] : [];
    })
  );
};

/** @internal for tests */
export const clearProfileCache = (): void => {
  cache.clear();
  inFlight.clear();
  without.clear();
  batches.clear();
};
