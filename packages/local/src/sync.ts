/**
 * Syncing the outbox between the user's own devices (#466): the app decides what syncs and what
 * stays on the device. By default only drafts sync: an item signed and waiting for its upload
 * stays where its files are (files don't sync), and a sign-later item is never run by two
 * devices. The synced store is any `OutboxItemStore` (`/evolustr`: an Evolu database through
 * evolustr).
 */

import type { OutboxItem } from './item';
import { type Settler, settler } from './settle';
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
  /** Items the user keeps on this device now: the copy their other devices have stays */
  staysHere?: SyncsItem;
  /** When changed items go to the synced store; default at once */
  settle?: Settler;
}

/** Whether nothing differs but when and where it was written last */
const sameContent = (a: OutboxItem | undefined, b: OutboxItem): boolean => {
  const content = ({ updatedOn: _, updatedAt: __, ...rest }: OutboxItem) => JSON.stringify(rest);
  return a !== undefined && content(a) === content(b);
};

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
  const settle = options.settle ?? settler(0);
  const heldBy = async (store: OutboxItemStore, id: string) =>
    (await store.items()).find((item) => item.id === id);
  /** The item as it is here now goes to the synced store, unless that has it so already */
  const move = async (id: string): Promise<void> => {
    const item = await heldBy(local, id);
    if (!item || !syncs(item)) return;
    if (!sameContent(await heldBy(synced, id), item)) await synced.putItem(item);
    // Changed again meanwhile: that goes next
    if ((await heldBy(local, id))?.updatedAt === item.updatedAt) await local.removeItem(id);
  };
  return {
    items: async (pubkey) =>
      mergeItems(
        await local.items(pubkey),
        (await synced.items(pubkey).catch(() => [])).filter((item) => !options.staysHere?.(item))
      ),
    putItem: async (item) => {
      const stamped: OutboxItem = {
        ...item,
        device: item.device ?? options.device,
        updatedOn: options.device,
      };
      if (!syncs(stamped)) {
        settle.drop(item.id);
        await local.putItem(stamped);
        if (!options.staysHere?.(stamped)) await synced.removeItem(item.id).catch(() => {});
        return;
      }
      // Here first, and gone from here once the synced store has it: one it refuses (too big, not
      // unlocked), or never answers for, stays on this device
      const here = await local.putItem(stamped).then(
        () => undefined,
        (error: unknown) => ({ error })
      );
      if (here) return synced.putItem(stamped).catch(() => Promise.reject(here.error));
      await settle.settle(item.id, () => move(item.id).catch(() => {}));
    },
    removeItem: async (id) => {
      settle.drop(id);
      await Promise.all([local.removeItem(id), synced.removeItem(id).catch(() => {})]);
    },
  };
}

/** Another device changed it last (shown, so a changed draft doesn't surprise the user) */
export const changedElsewhere = (item: OutboxItem, device: string): boolean =>
  item.updatedOn !== undefined && item.updatedOn !== device;
