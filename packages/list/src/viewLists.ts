/**
 * @stufftr/list - what a view of lists shows: someone's list by its address, or the signed-in
 * user's lists. Framework-free: `<str-list-view>` uses it, and so can any other UI.
 */

import { formatAddress, parseAddress } from '@stufftr/core/nostr/address';
import { getPublicKey, hasNostrSigner, knownPublicKey } from '@stufftr/signer';
import { fetchLists, fetchMyLists } from './lists';
import type { BookmarkList, ListRelayOptions } from './types';

export interface ViewedLists {
  /** The reader's pubkey, whose lists can be changed; empty when it isn't known */
  me: string;
  /** Undefined: no address given, and nobody is signed in */
  lists?: BookmarkList[];
}

/**
 * The reader's key. For someone's list only if already known, so viewing one never asks the signer
 * (#705 review)
 */
const reader = async (ask: boolean): Promise<string> => {
  if (!ask) return knownPublicKey() ?? '';
  return hasNostrSigner() ? getPublicKey().catch(() => '') : '';
};

/** Loads the list at `address` (`kind:pubkey:d` or an `naddr1…`), or without one the user's own */
export async function loadViewedLists(
  address: string | undefined,
  options: ListRelayOptions = {}
): Promise<ViewedLists> {
  const me = await reader(!address);
  if (!address) return me ? { me, lists: await fetchMyLists(options) } : { me };
  const parts = parseAddress(address);
  const wanted = parts ? formatAddress(parts) : address;
  const lists = parts ? await fetchLists(parts.pubkey, options) : [];
  return { me, lists: lists.filter((list) => list.address === wanted) };
}
