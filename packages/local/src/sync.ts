/**
 * Syncing the outbox between the user's own devices (#466): the app decides what syncs and what
 * stays on the device. By default only drafts sync: an item signed and waiting for its upload
 * stays where its files are (files don't sync), and a sign-later item is never run by two
 * devices. The synced store is any `OutboxItemStore` (`/evolustr`: an Evolu database through
 * evolustr).
 */

import type { OutboxItem } from './item';
import type { OutboxItemStore } from './storage';

/** Which items sync; default drafts only */
export type SyncsItem = (item: OutboxItem) => boolean;

export const syncsDrafts: SyncsItem = (item) => item.state === 'draft';

/**
 * Queued to be signed when it's sent (`signLater`): it never syncs, whatever the app's rule. Two
 * devices running it would sign it twice, two different posts (#292); a signed item sent twice is
 * one event, so it may sync.
 */
export const signsOnThisDevice = (item: OutboxItem): boolean =>
  item.signLater === true && item.state !== 'draft';

export interface SplitItemsOptions {
  /** This device (`deviceId()` in `/web`): items note it as where their files are */
  device: string;
  /** Which items go to the synced store; default `syncsDrafts`. Never a queued sign-later item */
  syncs?: SyncsItem;
}

/** Each item once, the newest version where both stores have it; oldest first */
export function mergeItems(...lists: OutboxItem[][]): OutboxItem[] {
  const byId = new Map<string, OutboxItem>();
  for (const item of lists.flat()) {
    const known = byId.get(item.id);
    if (!known || item.updatedAt > known.updatedAt) byId.set(item.id, item);
  }
  return [...byId.values()].sort((a, b) => a.createdAt - b.createdAt);
}

/**
 * One item store over a local and a synced one: items the app syncs (`syncs`) go to the synced
 * store (never one queued to sign later: `signsOnThisDevice`), the others stay local, and an
 * item moves when that changes (a draft queued for upload
 * moves to this device, which holds its files). Each item written notes this device as the one
 * that changed it, and, the first time, as the one holding its files.
 */
export function splitItemStore(
  local: OutboxItemStore,
  synced: OutboxItemStore,
  options: SplitItemsOptions
): OutboxItemStore {
  const rule = options.syncs ?? syncsDrafts;
  const syncs: SyncsItem = (item) => !signsOnThisDevice(item) && rule(item);
  return {
    items: async (pubkey) =>
      mergeItems(await local.items(pubkey), await synced.items(pubkey).catch(() => [])),
    putItem: async (item) => {
      const stamped: OutboxItem = {
        ...item,
        device: item.device ?? options.device,
        updatedOn: options.device,
      };
      if (!syncs(stamped)) {
        await local.putItem(stamped);
        await synced.removeItem(item.id).catch(() => {});
        return;
      }
      // Here first, and gone from here once the synced store has it: one it refuses (too big, not
      // unlocked), or never answers for, stays on this device
      const here = await local.putItem(stamped).then(
        () => undefined,
        (error: unknown) => ({ error })
      );
      try {
        await synced.putItem(stamped);
      } catch {
        if (here) throw here.error;
        return;
      }
      await local.removeItem(item.id).catch(() => {});
    },
    removeItem: async (id) => {
      await Promise.all([local.removeItem(id), synced.removeItem(id).catch(() => {})]);
    },
  };
}

/** Another device changed it last (shown, so a changed draft doesn't surprise the user) */
export const changedElsewhere = (item: OutboxItem, device: string): boolean =>
  item.updatedOn !== undefined && item.updatedOn !== device;
