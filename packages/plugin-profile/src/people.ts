/**
 * @stufftr/plugin-profile - finding people to pick or mention
 *
 * People the user knows come first: those the app names (`known`, e.g. the people they chat
 * with), then those they follow (their kind 3 list), then anyone found by name (NIP-50 search,
 * `searchProfiles`). Used by the composer's `@` mentions, <str-profile-input> and chats' "New
 * chat". No DOM dependencies.
 */

import { newestOf } from '@stufftr/core/helpers/compare';
import { isPubkey } from '@stufftr/core/helpers/hex';
import {
  fetchEvents,
  fetchProfiles,
  getCachedProfile,
  knownPublicKey,
  type NostrProfile,
} from '@stufftr/signer';
import { type FoundProfile, profileName, searchProfiles } from './search';

/** Where to look for people */
export interface PeopleSources {
  /** Pubkeys the app knows the user cares about, most relevant first (e.g. their chats) */
  known?: readonly string[];
  /** Whose follows come next; default: the signed-in user, if the app knows them */
  self?: string;
  /** Relays for the follow list and profiles; default: the signer package's relays */
  relays?: string[];
  /** Relays for the search by name (NIP-50); default: `DEFAULT_SEARCH_RELAYS` */
  searchRelays?: string[];
  /** At most this many people; default 12 */
  limit?: number;
  /**
   * How long to wait for the follow list and the profiles not loaded yet (ms, default 1500); they
   * keep loading after it, for the next time. Those without a profile by then match by key only.
   */
  waitMs?: number;
}

/** Follows read from a list at most; a longer one is cut (its first ones are kept) */
const MAX_FOLLOWS = 500;
const DEFAULT_LIMIT = 12;
const DEFAULT_WAIT_MS = 1500;

/** The promise's value, or `fallback` when it takes longer than `ms` */
const within = <T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> =>
  Promise.race([promise, new Promise<T>((done) => setTimeout(() => done(fallback), ms))]);

/** The pubkeys a follow list (kind 3) names, in its order, without repeats */
export function followsOf(list: { tags: readonly (readonly string[])[] } | undefined): string[] {
  const pubkeys = (list?.tags ?? []).flatMap(([name, value]) =>
    name === 'p' && isPubkey(value) ? [value] : []
  );
  return [...new Set(pubkeys)];
}

const follows = new Map<string, Promise<string[]>>();
const followListeners = new Set<() => void>();

/** Whom `pubkey` follows (their newest kind 3), all of them, read once per page */
export function readFollows(pubkey: string, relays?: string[]): Promise<string[]> {
  const cached = follows.get(pubkey);
  if (cached) return cached;
  const read = fetchEvents({ kinds: [3], authors: [pubkey], limit: 1 }, relays)
    .then((events) => followsOf(newestOf(events)))
    .catch(() => {
      follows.delete(pubkey);
      return [];
    });
  follows.set(pubkey, read);
  return read;
}

/** The first ones `pubkey` follows (`MAX_FOLLOWS`), read once per page */
export const fetchFollows = async (pubkey: string, relays?: string[]): Promise<string[]> =>
  (await readFollows(pubkey, relays)).slice(0, MAX_FOLLOWS);

/** Calls `listener` when the user followed or unfollowed somebody here; returns the stop */
export function onFollowsChange(listener: () => void): () => void {
  followListeners.add(listener);
  return () => followListeners.delete(listener);
}

/**
 * How well a person matches what was typed: 0 their name starts with it, 1 a word of it does,
 * 2 it's in their name or NIP-05 address; undefined when it doesn't match. Nothing typed
 * matches everyone.
 */
export function matchRank(
  query: string,
  pubkey: string,
  profile?: NostrProfile
): number | undefined {
  const text = query.trim().toLowerCase();
  if (!text) return 0;
  const names = [profile?.display_name, profile?.name, profileName(pubkey, profile)]
    .filter((n): n is string => typeof n === 'string')
    .map((n) => n.toLowerCase());
  if (names.some((n) => n.startsWith(text))) return 0;
  if (names.some((n) => n.split(/\s+/).some((w) => w.startsWith(text)))) return 1;
  if (names.some((n) => n.includes(text))) return 2;
  if (profile?.nip05?.toLowerCase().includes(text)) return 2;
  return undefined;
}

/** The people of `pubkeys` matching `query`, best first; equal ones keep their order */
export function rankPeople(
  query: string,
  pubkeys: readonly string[],
  profiles: ReadonlyMap<string, NostrProfile>
): FoundProfile[] {
  return pubkeys
    .flatMap((pubkey, at) => {
      const profile = profiles.get(pubkey);
      const rank = matchRank(query, pubkey, profile);
      return rank === undefined ? [] : [{ pubkey, profile: profile ?? {}, rank, at }];
    })
    .sort((a, b) => a.rank - b.rank || a.at - b.at)
    .map(({ pubkey, profile }) => ({ pubkey, profile }));
}

/** Lists of people as one, each person once (where they first appear) */
export function mergePeople(...lists: readonly (readonly FoundProfile[])[]): FoundProfile[] {
  const seen = new Set<string>();
  return lists.flat().filter(({ pubkey }) => !seen.has(pubkey) && !!seen.add(pubkey));
}

/**
 * People the user knows matching `query`: `known`, then their follows. Quick after the first
 * time (lists and profiles are kept); nothing typed lists them all, up to `limit`.
 */
export async function nearPeople(
  query: string,
  sources: PeopleSources = {}
): Promise<FoundProfile[]> {
  const self = sources.self ?? knownPublicKey();
  const wait = sources.waitMs ?? DEFAULT_WAIT_MS;
  const followed = self ? await within(fetchFollows(self, sources.relays), wait, []) : [];
  const pubkeys = [...new Set([...(sources.known ?? []), ...followed])].filter((p) => p !== self);
  const loading = fetchProfiles(pubkeys, sources.relays ? { relays: sources.relays } : {});
  await within(loading, wait, undefined);
  const profiles = new Map(
    pubkeys.flatMap((p) => {
      const profile = getCachedProfile(p);
      return profile ? [[p, profile] as const] : [];
    })
  );
  const known = new Set(sources.known ?? []);
  const followedSet = new Set(followed);
  const relationOf = (pubkey: string): FoundProfile['relation'] =>
    known.has(pubkey) ? 'known' : followedSet.has(pubkey) ? 'follows' : undefined;
  const ranked = rankPeople(query, pubkeys, profiles).map((p) => {
    const relation = relationOf(p.pubkey);
    return relation ? { ...p, relation } : p;
  });
  // Among the matches, those the app knows come before follows
  return mergePeople(
    ranked.filter((p) => p.relation === 'known'),
    ranked
  ).slice(0, sources.limit ?? DEFAULT_LIMIT);
}

/** People for `query`: those the user knows (`nearPeople`), then found by name */
export async function findPeople(
  query: string,
  sources: PeopleSources = {}
): Promise<FoundProfile[]> {
  const [near, found] = await Promise.all([
    nearPeople(query, sources),
    searchProfiles(query, sources.searchRelays ? { relays: sources.searchRelays } : {}).catch(
      () => []
    ),
  ]);
  return mergePeople(near, found).slice(0, sources.limit ?? DEFAULT_LIMIT);
}

/** The user's follow list is another one now */
export const setFollows = (pubkey: string, list: readonly string[]): void => {
  follows.set(pubkey, Promise.resolve([...list]));
  for (const listener of followListeners) listener();
};

/** @internal for tests */
export const clearFollows = (): void => follows.clear();
