/**
 * The manifests in the user's private lists and in their groups' lists, for an app's menu
 * (`<str-app-nav>`, #943), and "Save for me": adding to the private list "My manifests". A manifest
 * published in a group's space is there too
 */

import { asError } from '@stufftr/core/helpers/result';
import { linkAddressOf } from '@stufftr/core/nostr/address';
import { fetchSpaceEvents, onSpaceEventsChange, spaceOf } from '@stufftr/local/private';
import { NIP78_KIND } from '@stufftr/manifest/nip78';
import type { MenuPage, MenuPages } from '@stufftr/plugins/menu';
import { getPublicKey, knownPublicKey, type SignedEvent } from '@stufftr/signer';
import { hasItem, itemFor, listAddress, listAtAddress, parseList } from './core';
import { addToList, removeFromList } from './lists';
import { MANIFESTS_LIST } from './manifestsList';
import { BOOKMARK_SET_KIND, BOOKMARKS_KIND, type BookmarkList } from './types';

const isManifest = (address: string): boolean => address.startsWith(`${NIP78_KIND}:`);

const listsIn = async (places: Parameters<typeof fetchSpaceEvents>[1]): Promise<BookmarkList[]> => {
  const events = await fetchSpaceEvents({ kinds: [BOOKMARKS_KIND, BOOKMARK_SET_KIND] }, places);
  return events.flatMap((event) => parseList(event) ?? []);
};

const addressesIn = (list: BookmarkList): string[] =>
  list.items.flatMap(({ tag, value }) => (tag === 'a' && isManifest(value) ? [value] : []));

const groupName = (event: { id?: string }): string => spaceOf(event.id)?.name ?? '';

async function menuPages(): Promise<MenuPage[]> {
  const mine = (await listsIn(['private'])).flatMap(addressesIn);
  const shared = (await listsIn(['community'])).flatMap((list) =>
    addressesIn(list).map((src) => ({ src, note: groupName(list.event) }))
  );
  // A type label says it is a manifest, not a post kept as app data
  const held: SignedEvent[] = await fetchSpaceEvents(
    { kinds: [NIP78_KIND], '#l': ['manifest', 'dashboard'] },
    ['community']
  );
  const published = held.flatMap((event) => {
    const src = linkAddressOf(event);
    return src ? [{ src, note: groupName(event) }] : [];
  });
  const pages = [...mine.map((src) => ({ src, isMine: true })), ...shared, ...published];
  return pages.filter(({ src }, i) => pages.findIndex((page) => page.src === src) === i);
}

/** The private list "My manifests", as it is now or empty */
async function myManifests(): Promise<BookmarkList | null> {
  const pubkey = knownPublicKey() ?? (await getPublicKey());
  const address = listAddress(BOOKMARK_SET_KIND, pubkey, MANIFESTS_LIST.dTag);
  const lists = await listsIn(['private']);
  return (
    lists.find((list) => list.address === address) ?? listAtAddress(address, MANIFESTS_LIST.label)
  );
}

async function change(src: string, save: boolean): Promise<string | undefined> {
  const item = itemFor(src);
  try {
    if (save) {
      const list = await myManifests();
      const added = list && (await addToList(list, item));
      return added?.success ? undefined : (added?.error.message ?? 'No list to save it to');
    }
    // From every private list that has it: it is in the menu because of any of them
    for (const list of await listsIn(['private'])) {
      const removed = hasItem(list, item) ? await removeFromList(list, item) : undefined;
      if (removed && !removed.success) return removed.error.message;
    }
    return undefined;
  } catch (error) {
    return asError(error).message;
  }
}

/** What the menu registers (`registerMenuPages`) */
export const LIST_MENU_PAGES: Pick<MenuPages, 'follow' | 'change'> = {
  follow: (listener) => {
    let reads = 0;
    const update = async () => {
      const at = ++reads;
      const pages = await menuPages();
      if (at === reads) listener(pages);
    };
    const stop = onSpaceEventsChange(() => void update());
    void update();
    return () => {
      reads += 1;
      stop();
    };
  },
  change,
};
