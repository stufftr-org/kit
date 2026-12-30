/**
 * @stufftr/list - reading and publishing lists
 *
 * Reads lists from the user's relays and publishes changes through the signer
 * (`signAndPublish`), so test mode (dry run) and the user's relays apply.
 */

import { newestOf } from '@stufftr/core/helpers/compare';
import { fail, type Result } from '@stufftr/core/helpers/result';
import type { NostrTag } from '@stufftr/core/nostr/event';
import { DELETION_KIND } from '@stufftr/core/nostr/event';
import {
  DEFAULT_RELAYS,
  type FetchFilter,
  fetchEvents,
  fetchUserRelays,
  getPublicKey,
  getPublishRelays,
  signAndPublish,
} from '@stufftr/signer';
import {
  currentLists,
  deletionEvent,
  newSetDTag,
  newSetEvent,
  parseList,
  renamedEvent,
  withBookmarks,
  withItem,
  withoutItem,
} from './core';
import {
  BOOKMARK_LISTS,
  type BookmarkList,
  type ListEvent,
  type ListItem,
  type ListRelayOptions,
} from './types';

const now = (): number => Math.floor(Date.now() / 1000);

const readRelays = (pubkey: string, options: ListRelayOptions): Promise<string[]> =>
  fetchUserRelays(pubkey, options.relays ?? DEFAULT_RELAYS);

/**
 * `pubkey`'s lists of `options.listKind` (default: the bookmarks list and bookmark sets),
 * without deleted ones. The bookmarks list is always there (empty if they have none yet).
 */
export async function fetchLists(
  pubkey: string,
  options: ListRelayOptions = {}
): Promise<BookmarkList[]> {
  const listKind = options.listKind ?? BOOKMARK_LISTS;
  const relays = await readRelays(pubkey, options);
  const kinds = listKind.standard ? [listKind.standard, listKind.set] : [listKind.set];
  const events = await fetchEvents(
    [
      { kinds, authors: [pubkey] },
      { kinds: [DELETION_KIND], authors: [pubkey], '#k': [String(listKind.set)] },
    ],
    relays,
    { waitForAll: true, complete: true }
  );
  return withBookmarks(currentLists(events), pubkey, listKind);
}

/** The signed-in user's lists */
export async function fetchMyLists(options: ListRelayOptions = {}): Promise<BookmarkList[]> {
  return fetchLists(await getPublicKey(), options);
}

/** The newest copy of `list` on relays, so an edit doesn't undo one made elsewhere */
async function latestEvent(list: BookmarkList, options: ListRelayOptions): Promise<ListEvent> {
  const filter: FetchFilter =
    list.dTag !== ''
      ? { kinds: [list.kind], authors: [list.pubkey], '#d': [list.dTag] }
      : { kinds: [list.kind], authors: [list.pubkey] };
  const events = await fetchEvents(filter, await readRelays(list.pubkey, options), {
    waitForAll: true,
    complete: true,
  });
  return newestOf<ListEvent>([list.event, ...events]) ?? list.event;
}

/** Sign and publish to the user's relays; fails when no relay accepted it */
async function publish(event: ListEvent, options: ListRelayOptions): Promise<Result<ListEvent>> {
  try {
    const tags = event.tags.filter((t): t is NostrTag => t.length > 0);
    if (options.publish) {
      const published = await options.publish({ ...event, tags }, options.relays ?? DEFAULT_RELAYS);
      return { success: true, data: published as ListEvent };
    }
    const relays = await getPublishRelays(event.pubkey, options.relays ?? DEFAULT_RELAYS);
    const { signedEvent, publishResults } = await signAndPublish({ ...event, tags }, relays);
    if (publishResults.success === 0) return fail('No relay accepted the event');
    return { success: true, data: signedEvent };
  } catch (error) {
    return fail(error);
  }
}

// Module state: who hears of a list published here (a list field's counts, #691)
const listeners = new Set<(list: BookmarkList) => void>();

/** Hears of every list this page publishes (saved to, created, changed); returns the stop */
export function onListPublished(listener: (list: BookmarkList) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

async function publishList(
  event: ListEvent,
  options: ListRelayOptions
): Promise<Result<BookmarkList>> {
  const published = await publish(event, options);
  if (!published.success) return published;
  const list = parseList(published.data);
  if (!list) return fail('Not a list event');
  for (const listener of listeners) listener(list);
  return { success: true, data: list };
}

/** Add `item` to the newest version of `list` */
export const addToList = (
  list: BookmarkList,
  item: ListItem,
  options: ListRelayOptions = {}
): Promise<Result<BookmarkList>> => addItemsToList(list, [item], options);

/** Add `items` to the newest version of `list`, in one event */
export async function addItemsToList(
  list: BookmarkList,
  items: ListItem[],
  options: ListRelayOptions = {}
): Promise<Result<BookmarkList>> {
  try {
    const latest = await latestEvent(list, options);
    const at = now();
    const added = items.reduce((event, item) => withItem(event, item, at, options.pages), latest);
    // Already in the published list: nothing to publish
    const unchanged = added === latest && latest.created_at > 0 && parseList(latest);
    if (unchanged) return { success: true, data: unchanged };
    return publishList({ ...added, created_at: Math.max(at, latest.created_at + 1) }, options);
  } catch (error) {
    return fail(error);
  }
}

/** Remove `item` (any version of the same wiki entity, any id of the place `options.pages` name) from the newest version of `list` */
export async function removeFromList(
  list: BookmarkList,
  item: ListItem,
  options: ListRelayOptions = {}
): Promise<Result<BookmarkList>> {
  try {
    const latest = await latestEvent(list, options);
    return publishList(withoutItem(latest, item, now(), options.pages), options);
  } catch (error) {
    return fail(error);
  }
}

/**
 * Create a set (bookmark set, or of `options.listKind`, e.g. a calendar) for the signed-in
 * user, optionally with its first items. Its d-tag
 * comes from the title and `type`, what it holds (newSetDTag): when the user has that list already, the items are
 * added to it (it keeps its title).
 */
export async function createList(
  params: { title: string; description?: string; items?: ListItem[]; type?: string },
  options: ListRelayOptions = {}
): Promise<Result<BookmarkList>> {
  try {
    const pubkey = await getPublicKey();
    const dTag = newSetDTag(params.title, Math.random().toString(36).slice(2, 8), params.type);
    const kind = (options.listKind ?? BOOKMARK_LISTS).set;
    const list = parseList(newSetEvent({ ...params, pubkey, dTag, kind }, 0));
    if (!list) return fail('Not a list event');
    // Unpublished (createdAt 0): addItemsToList starts from the user's copy if there is one
    return addItemsToList(list, params.items ?? [], options);
  } catch (error) {
    return fail(error);
  }
}

/** Give a set another title, in its newest version; its address stays, so what names it still does */
export async function renameList(
  list: BookmarkList,
  title: string,
  options: ListRelayOptions = {}
): Promise<Result<BookmarkList>> {
  if (list.dTag === '') return fail('Only sets have a title');
  try {
    return await publishList(renamedEvent(await latestEvent(list, options), title, now()), options);
  } catch (error) {
    return fail(error);
  }
}

/** Ask relays to delete a set (NIP-09). The bookmarks list itself can't be deleted. */
export async function deleteList(
  list: BookmarkList,
  options: ListRelayOptions = {}
): Promise<Result<void>> {
  if (list.dTag === '') {
    return fail('Only sets can be deleted');
  }
  const published = await publish(deletionEvent(list, now()), options);
  return published.success ? { success: true, data: undefined } : published;
}
