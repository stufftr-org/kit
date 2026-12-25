import { relayListOf } from '@stufftr/core/nostr/relayList';
import { canonicalRelayUrl, ownRelayUrls } from '@stufftr/core/nostr/relays';
import { DEFAULT_RELAYS, fetchEvents } from './fetch';
import type { SignedEvent } from './index';
import { knownPublicKey } from './knownPubkey';

/** Relays that index user metadata: profiles (kind 0) and NIP-65 relay lists (kind 10002) */
export const INDEXER_RELAYS = ['wss://purplepag.es'];

/** Whether the lists are the signed-in user's own (`own` of `relayListOf`) */
export interface RelayListUrlsOptions {
  own?: boolean;
}

/**
 * Relay URLs from each author's newest kind 10002 event, read and write alike:
 * many clients mark every relay "read", and callers mostly want "where this
 * user's events live". Public `wss://` ones only, unless the lists are the user's `own` (#758).
 */
export const relayListUrls = (
  events: SignedEvent[],
  { own }: RelayListUrlsOptions = {}
): string[] => relayListOf(events, { own });

/**
 * Write relays (marked "write" or unmarked) from the newest kind 10002 event, all its relays if it
 * has none; public ones only, unless it's the user's `own`.
 */
export const publishRelayListUrls = (
  events: SignedEvent[],
  { own }: RelayListUrlsOptions = {}
): string[] => relayListOf(events, { mode: 'write', own });

/** Whether it's the signed-in user: their own relays may be on their device or network */
const isUser = (pubkey: string): boolean => pubkey === knownPublicKey();

/** Relays of lists, then those the caller gave (any it likes), each once */
const withGiven = (urls: string[], given: string[]): string[] => [
  ...new Set([...urls, ...given.map((url) => canonicalRelayUrl(url, { own: true }) ?? url)]),
];

const listCache = new Map<string, Promise<SignedEvent[]>>();

function fetchRelayList(pubkey: string, relays: string[]): Promise<SignedEvent[]> {
  const key = `${pubkey}|${relays.join(',')}`;
  let cached = listCache.get(key);
  if (!cached) {
    // fetchEvents resolves [] when relays fail or time out: only a found list is kept
    const forget = (): SignedEvent[] => {
      listCache.delete(key);
      return [];
    };
    cached = fetchEvents({ authors: [pubkey], kinds: [10002] }, [
      ...relays,
      ...INDEXER_RELAYS,
    ]).then((events) => (events.length > 0 ? events : forget()), forget);
    listCache.set(key, cached);
  }
  return cached;
}

/**
 * The NIP-65 relays of `pubkeys` plus `relays`, so feeds find events published
 * only to the authors' own relays. Falls back to `relays` if no list is found.
 * Of others' lists only public `wss://` relays, so their posts can't make the reader's browser
 * connect to its own device or network; the signed-in user's own list counts as it is (#758).
 * Found lists are cached per pubkey; a lookup that found none is tried again next time.
 */
export async function fetchUserRelays(
  pubkeys: string | string[],
  relays: string[] = DEFAULT_RELAYS
): Promise<string[]> {
  const lists = await Promise.all(
    (Array.isArray(pubkeys) ? pubkeys : [pubkeys]).map(async (pk) =>
      relayListUrls(await fetchRelayList(pk, relays), { own: isUser(pk) })
    )
  );
  return withGiven(lists.flat(), relays);
}

/** The signer's write relays (NIP-07 getRelays), if it provides them */
async function signerWriteRelays(): Promise<string[]> {
  if (typeof window === 'undefined' || !window.nostr?.getRelays) return [];
  try {
    const relayMap = await window.nostr.getRelays();
    return ownRelayUrls(
      Object.entries(relayMap).flatMap(([url, config]) => (config.write ? [url] : []))
    );
  } catch {
    return [];
  }
}

/**
 * Where to publish `pubkey`'s events: the signer's write relays (NIP-07
 * getRelays), the user's NIP-65 write relays, and `relays` for reach.
 */
export async function getPublishRelays(
  pubkey: string,
  relays: string[] = DEFAULT_RELAYS
): Promise<string[]> {
  const [signer, list] = await Promise.all([
    signerWriteRelays(),
    fetchRelayList(pubkey, relays).then((events) =>
      publishRelayListUrls(events, { own: isUser(pubkey) })
    ),
  ]);
  return withGiven([...signer, ...list], relays);
}

/** @internal for tests */
export function clearRelayListCache(): void {
  listCache.clear();
}
