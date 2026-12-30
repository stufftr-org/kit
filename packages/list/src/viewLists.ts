/**
 * @stufftr/list - what a view of lists shows: someone's list by its address, or the signed-in
 * user's lists. Framework-free: `<str-list-view>` uses it, and so can any other UI.
 */

import { formatAddress, parseAddress } from '@stufftr/core/nostr/address';
import { getPublicKey, hasNostrSigner, knownPublicKey } from '@stufftr/signer';
import { listAtAddress } from './core';
import { fetchLists } from './lists';
import { LIST_TYPE_NAMES, type ListTypeName, listKindsOf, typeOfList } from './listTypes';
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

/** Someone's lists of these types, by type and title */
async function listsOfTypes(
  pubkey: string,
  types: readonly ListTypeName[],
  options: ListRelayOptions
): Promise<BookmarkList[]> {
  const found = await Promise.all(
    listKindsOf(types).map((listKind) => fetchLists(pubkey, { ...options, listKind }))
  );
  return types.flatMap((type) => found.flat().filter((list) => typeOfList(list) === type));
}

/**
 * Loads the list at `address` (`kind:pubkey:d` or an `naddr1…`), or without one the user's own, of
 * `types` (default bookmarks, and lists of that kind that say what they hold). The user's own that isn't
 * made yet is an empty one (`createdAt` 0) called `title`: adding to it makes it
 */
export async function loadViewedLists(
  address: string | undefined,
  options: ListRelayOptions = {},
  types: readonly ListTypeName[] = ['bookmarks', 'calendars', 'venues'],
  title?: string
): Promise<ViewedLists> {
  const me = await reader(!address);
  if (!address) return me ? { me, lists: await listsOfTypes(me, types, options) } : { me };
  const parts = parseAddress(address);
  const wanted = parts ? formatAddress(parts) : address;
  const listKind = listKindsOf(LIST_TYPE_NAMES).find(({ set }) => set === parts?.kind);
  const lists = parts
    ? await fetchLists(parts.pubkey, { ...options, ...(listKind ? { listKind } : {}) })
    : [];
  const found = lists.filter((list) => list.address === wanted);
  const own = found.length === 0 && parts?.pubkey === me ? listAtAddress(wanted, title) : null;
  return { me, lists: own ? [own] : found };
}
