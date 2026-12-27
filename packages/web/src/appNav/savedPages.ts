/**
 * The manifests the user saved, as pages of <str-app-nav> (#943): those in their own private space,
 * and those their groups share. Read from the spaces like any post; loaded only by a menu that
 * shows them
 */

import { linkAddressOf, parseAddress } from '@stufftr/core/nostr/address';
import {
  fetchSpaceEvents,
  onSpaceEventsChange,
  ownSpace,
  removeSavedPost,
  savePost,
  spaceOf,
} from '@stufftr/local/private';
import { eventToEnvelope } from '@stufftr/manifest/envelopeNostr';
import { NIP78_KIND } from '@stufftr/manifest/nip78';
import { MANIFEST_LIST_FILTER } from '@stufftr/render/manifestListing';
import { fetchEvents, type SignedEvent } from '@stufftr/signer';
import type { NavPage } from './items';

const read = (places: Parameters<typeof fetchSpaceEvents>[1]): Promise<SignedEvent[]> =>
  fetchSpaceEvents({ kinds: [NIP78_KIND], ...MANIFEST_LIST_FILTER }, places);

/** One page per address, the user's own copy first, then what a group shares, by its name */
async function savedPages(): Promise<NavPage[]> {
  const pages = new Map<string, NavPage>();
  const events = [...(await read(['private'])), ...(await read(['community']))];
  for (const event of events) {
    const src = linkAddressOf(event);
    if (!src || pages.has(src)) continue;
    const label = eventToEnvelope(event)?.metadata?.name?.trim();
    if (!label) continue;
    const space = spaceOf(event.id);
    const from = space?.own ? { isSaved: true } : { note: space?.name ?? '' };
    pages.set(src, { id: src, src, label, icon: '📄', ...from });
  }
  return [...pages.values()];
}

export interface SavedPages {
  /** Whether something can be saved here */
  canSave: () => boolean;
  /** Saves the manifest at an address, or takes it out: why it didn't work, else undefined */
  change: (address: string, save: boolean, relays?: string[]) => Promise<string | undefined>;
  stop: () => void;
}

/** Follows what is saved; `listener` gets the pages now and with each change */
export function followSavedPages(listener: (pages: readonly NavPage[]) => void): SavedPages {
  let reads = 0;
  const update = async () => {
    const at = ++reads;
    const pages = await savedPages();
    if (at === reads) listener(pages);
  };
  const stopFollowing = onSpaceEventsChange(() => void update());
  void update();
  return {
    canSave: () => ownSpace() !== undefined,
    change: async (address, save, relays) => {
      const at = parseAddress(address);
      if (!at) return 'It has no address yet';
      const filter = { kinds: [at.kind], authors: [at.pubkey], '#d': [at.d] };
      const found = save
        ? await fetchEvents(filter, relays, { waitForAll: true })
        : await fetchSpaceEvents(filter, ['private']);
      const [newest] = found;
      if (!newest) return save ? 'It wasn’t found' : undefined;
      const done = await (save ? savePost(newest) : removeSavedPost(newest));
      return done.success ? undefined : done.error.message;
    },
    stop: () => {
      reads += 1;
      stopFollowing();
    },
  };
}
