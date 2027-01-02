/**
 * The custom emoji a person uses (NIP-51): those on their emoji list (kind 10030) and in the sets
 * it names (kind 30030)
 */

import { newestOf } from '@stufftr/core/helpers/compare';
import { parseAddress } from '@stufftr/core/nostr/address';
import { type CustomEmoji, customEmojiIn } from '@stufftr/core/nostr/customEmoji';
import { dTagOf } from '@stufftr/core/nostr/tags';
import { DEFAULT_RELAYS, type FetchFilter, fetchEvents, fetchUserRelays } from '@stufftr/signer';

const LIST_KIND = 10030;
const SET_KIND = 30030;
/** Sets of a list that are read at most */
const MAX_SETS = 20;

const read = async (pubkey: string): Promise<CustomEmoji[]> => {
  const own = await fetchUserRelays(pubkey).catch((): string[] => []);
  const relays = [...new Set([...own, ...DEFAULT_RELAYS])];
  const all = (filters: FetchFilter[]) => fetchEvents(filters, relays, { waitForAll: true });
  const list = newestOf(await all([{ kinds: [LIST_KIND], authors: [pubkey] }]));
  if (!list) return [];
  const sets = list.tags
    .flatMap(([name, address = '']) => (name === 'a' ? (parseAddress(address) ?? []) : []))
    .filter(({ kind }) => kind === SET_KIND)
    .slice(0, MAX_SETS);
  const found =
    sets.length === 0
      ? []
      : await all(sets.map((set) => ({ kinds: [SET_KIND], authors: [set.pubkey], '#d': [set.d] })));
  const newest = sets.flatMap(
    (set) => newestOf(found.filter((e) => e.pubkey === set.pubkey && dTagOf(e) === set.d)) ?? []
  );
  return customEmojiIn([list, ...newest].flatMap((event) => event.tags));
};

// Module state: once for each person until the page loads again; a failure is read again
const known = new Map<string, Promise<CustomEmoji[]>>();

/** A person's custom emoji, each shortcode once: their own list's before the sets' */
export const customEmojiOf = (pubkey: string): Promise<CustomEmoji[]> => {
  const before = known.get(pubkey);
  if (before) return before;
  const reading = read(pubkey).catch((): CustomEmoji[] => {
    known.delete(pubkey);
    return [];
  });
  known.set(pubkey, reading);
  return reading;
};
