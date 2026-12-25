/**
 * @stufftr/core/nostr/relayList - The relays of NIP-65 lists (kind 10002), read in one place (#758)
 *
 * A list is written by its author, so of anyone's but the user's own only public `wss://` relays are
 * used: showing someone's posts must not make the reader's browser connect to their own device or
 * network.
 */

import { newestFirst } from '../helpers/compare';
import type { NostrTag } from './event';
import { ownRelayUrls, publicRelayUrls } from './relays';

export const RELAY_LIST_KIND = 10002;

type RelayListEvent = {
  id: string;
  pubkey: string;
  kind: number;
  created_at: number;
  tags: NostrTag[] | string[][];
};

export interface RelayListOptions {
  /**
   * Only relays marked so or not marked; all of them when the list has none (a list marked
   * read-only everywhere is still where its author expects their events). Default: all
   */
  mode?: 'read' | 'write';
  /** The lists are the user's own: relays on their device and network count too (`ws://` as well) */
  own?: boolean;
  /** At most this many relays per list */
  limit?: number;
}

/** The relays of each author's newest list, by pubkey */
export function relayListsOf(
  events: readonly RelayListEvent[],
  { mode, own = false, limit }: RelayListOptions = {}
): Map<string, string[]> {
  const lists = new Map<string, string[]>();
  for (const event of [...events].sort(newestFirst)) {
    if (event.kind !== RELAY_LIST_KIND || lists.has(event.pubkey)) continue;
    const all = event.tags.filter((tag) => tag[0] === 'r' && tag[1]);
    const marked = mode ? all.filter((tag) => !tag[2] || tag[2] === mode) : all;
    const urls = (marked.length > 0 ? marked : all).map((tag) => tag[1]);
    const relays = own ? ownRelayUrls(urls) : publicRelayUrls(urls);
    lists.set(event.pubkey, relays.slice(0, limit));
  }
  return lists;
}

/** The relays of all authors' newest lists, each once */
export const relayListOf = (
  events: readonly RelayListEvent[],
  options?: RelayListOptions
): string[] => [...new Set([...relayListsOf(events, options).values()].flat())];
