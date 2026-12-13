/**
 * @stufftr/plugin-profile - finding people
 *
 * By name, through relays that support NIP-50 search of profiles (kind 0). Few relays do, so
 * they're configurable. No DOM dependencies.
 */

import { encodeNpub } from '@stufftr/core/nostr/nip19';
import { fetchEvents, type NostrProfile, newestProfiles } from '@stufftr/signer';

/** Relays searched by default (NIP-50 on kind 0) */
export const DEFAULT_SEARCH_RELAYS = ['wss://relay.nostr.band', 'wss://search.nos.today'];

export interface FoundProfile {
  pubkey: string;
  profile: NostrProfile;
  /** How the user knows them: named by the app (`known`, e.g. their chats), or followed */
  relation?: 'known' | 'follows';
}

/** What a found profile is called: display name, else name, else the start of its key */
export const profileName = (pubkey: string, profile?: NostrProfile): string =>
  profile?.display_name?.trim() || profile?.name?.trim() || `${pubkey.slice(0, 8)}…`;

/** Search results, those whose name starts with the query first */
const ranked = (events: Parameters<typeof newestProfiles>[0], text: string): FoundProfile[] => {
  const lower = text.toLowerCase();
  const startsWith = (found: FoundProfile) =>
    profileName(found.pubkey, found.profile).toLowerCase().startsWith(lower) ? 0 : 1;
  return [...newestProfiles(events)]
    .map(([pubkey, profile]) => ({ pubkey, profile }))
    .sort((a, b) => startsWith(a) - startsWith(b));
};

/** The start of a pubkey's npub: `npub1abcd…wxyz`, to tell apart people of the same name */
export const shortNpub = (pubkey: string): string => {
  const npub = encodeNpub(pubkey) ?? pubkey;
  return `${npub.slice(0, 10)}…${npub.slice(-4)}`;
};

/**
 * What tells a person apart from others of the same name: their NIP-05 or zap address (as they
 * wrote it, not checked), and the start of their npub
 */
export const personDetail = (pubkey: string, profile?: NostrProfile): string => {
  const address = profile?.nip05?.trim() || profile?.lud16?.trim();
  return address ? `${address} · ${shortNpub(pubkey)}` : shortNpub(pubkey);
};

/**
 * Profiles matching `query`, those whose name starts with it first. Fewer than 2 characters
 * find nothing. Resolves a moment after the first relay answered (`settleMs`, default 1 s), so a
 * slow relay doesn't hold it; `onFound` gets the results as each relay answers.
 */
export async function searchProfiles(
  query: string,
  options: {
    relays?: string[];
    limit?: number;
    settleMs?: number;
    onFound?: (found: FoundProfile[]) => void;
  } = {}
): Promise<FoundProfile[]> {
  const text = query.trim();
  if (text.length < 2) return [];
  const onFound = options.onFound;
  const events = await fetchEvents(
    { kinds: [0], search: text, limit: options.limit ?? 20 },
    options.relays ?? DEFAULT_SEARCH_RELAYS,
    {
      waitForAll: true,
      settleMs: options.settleMs ?? 1000,
      relayTimeoutMs: 5000,
      ...(onFound ? { onUpdate: (found) => onFound(ranked(found, text)) } : {}),
    }
  );
  return ranked(events, text);
}
