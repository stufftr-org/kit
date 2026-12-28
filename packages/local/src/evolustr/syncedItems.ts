/**
 * The synced side of the outbox's items (#1009): the synced database once it's open, and until
 * then this device's copy of it, so drafts show and can be removed while sync connects. What is
 * removed meanwhile, or while the database doesn't answer, is noted and removed there next time.
 */

import type { OutboxItem } from '../item';
import type { SettingsStore } from '../settings';
import type { OutboxItemStore } from '../storage';

type Synced = OutboxItemStore & { onChange: (listener: () => void) => () => void };

/** A removal the database hasn't seen */
interface Removal {
  pubkey: string;
  /** Unix seconds, as an item's `updatedAt` */
  at: number;
}
const removalOf = (value: unknown): Removal => value as Removal;

/** `copy`: where this device keeps its copy; `removed`: the noted removals, by item id */
export const syncedItems = (copy: OutboxItemStore, removed: SettingsStore) => {
  let target: Synced | undefined;
  let stop = () => {};

  const removeHere = async (id: string) => {
    const held = (await copy.items()).find((item) => item.id === id);
    if (!held) return;
    await removed.set(id, { pubkey: held.pubkey, at: Math.floor(Date.now() / 1000) });
    await copy.removeItem(id);
  };

  const store: OutboxItemStore = {
    items: async (pubkey) => (target ?? copy).items(pubkey),
    putItem: async (item) => {
      if (!target) throw new Error('Sync is not ready');
      await target.putItem(item);
    },
    removeItem: async (id) => {
      if (!target) return removeHere(id);
      await target.removeItem(id).catch(() => removeHere(id));
    },
  };

  /** The copy as `synced` is now */
  const refresh = async (synced: Synced, owner: string) => {
    const now = await synced.items(owner);
    const held = new Map((await copy.items(owner)).map((item) => [item.id, item]));
    for (const item of now) {
      if (target !== synced) return;
      if (JSON.stringify(held.get(item.id)) !== JSON.stringify(item)) await copy.putItem(item);
      held.delete(item.id);
    }
    if (target !== synced) return;
    for (const id of held.keys()) await copy.removeItem(id);
  };

  /** The database is open, `owner`'s: what was removed meanwhile goes there first */
  const attach = async (synced: Synced, owner: string) => {
    const have = new Map((await synced.items(owner)).map((item) => [item.id, item]));
    for (const [id, value] of Object.entries(await removed.all())) {
      const { pubkey, at } = removalOf(value);
      if (pubkey !== owner) continue;
      const item = have.get(id);
      // Changed later on another device: it stays
      if (item && item.updatedAt <= at) await synced.removeItem(id);
      await removed.remove(id);
    }
    target = synced;
    let refreshing = Promise.resolve();
    const update = () => {
      refreshing = refreshing.then(() => refresh(synced, owner)).catch(() => {});
    };
    stop = synced.onChange(update);
    update();
  };

  /**
   * Items kept on this device while sync was off, or not ready, go where they belong (`put`); one
   * changed later on another device stays as it is there
   */
  const moveOver = async (
    from: OutboxItemStore,
    owner: string,
    put: (item: OutboxItem) => unknown
  ) => {
    const have = new Map((await store.items(owner)).map((item) => [item.id, item.updatedAt]));
    for (const item of await from.items(owner)) {
      if ((have.get(item.id) ?? 0) > item.updatedAt) await from.removeItem(item.id);
      else await put(item);
    }
  };

  /** The database is closed: from the copy again */
  const detach = () => {
    stop();
    stop = () => {};
    target = undefined;
  };

  /** Takes the copy, or one account's, off this device */
  const forget = async (owner?: string) => {
    for (const item of await copy.items(owner)) await copy.removeItem(item.id);
  };

  return { store, attach, moveOver, detach, forget };
};
