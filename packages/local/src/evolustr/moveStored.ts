/**
 * Drafts and settings where the user has them now (ADR-0033): after a choice changed, what goes to
 * their devices moves over, and what stays here is copied back. The copy the other devices have
 * stays, until the user has it removed everywhere (`removeSynced`).
 */

import { isUnder, type StoreRef } from '@stufftr/core/helpers/stores';
import type { SettingsStore } from '../settings';
import type { OutboxItemStore } from '../storage';
import { goesToDevices, refOfItem, refOfSetting, registeredStores } from '../storeRegistry';
import type { SyncsItem } from '../sync';

/** Whether a setting goes to the user's devices */
export const settingSyncs = (name: string): boolean => {
  const ref = refOfSetting(name);
  return !!ref && goesToDevices(ref);
};
/** Whether an outbox item does */
export const itemSyncs: SyncsItem = (item) => {
  const ref = refOfItem(item);
  return !!ref && goesToDevices(ref);
};
/** The user keeps such items on this device */
export const itemStaysHere: SyncsItem = (item) => {
  const ref = refOfItem(item);
  return !!ref && !goesToDevices(ref);
};

/** The stores sync works with; `synced` and `owner` once the database is open */
export interface StoredSides {
  local: OutboxItemStore;
  /** Both sides, an item put where it goes (`splitItemStore`) */
  items: OutboxItemStore;
  synced?: OutboxItemStore;
  owner?: string;
  localSettings: SettingsStore;
  /** Settings that wait on this device until the database is open */
  waiting: SettingsStore;
  /** The synced settings, and those waiting for them (`deferredSettings`) */
  bridge: SettingsStore;
}

/** Items move once the database is open, only its account's (#789) */
async function moveItems({ local, items, synced, owner }: StoredSides): Promise<void> {
  if (!synced || !owner) return;
  for (const item of await local.items(owner)) await items.putItem(item);
  const here = new Set((await local.items(owner)).map((item) => item.id));
  for (const item of await synced.items(owner)) {
    if (itemStaysHere(item) && !here.has(item.id)) await local.putItem(item);
  }
}

/** Settings also move before the database is open: those that go over wait for it */
async function moveSettings({ localSettings, waiting, bridge }: StoredSides): Promise<void> {
  for (const [name, value] of Object.entries(await localSettings.all())) {
    if (!settingSyncs(name)) continue;
    await bridge.set(name, value);
    await localSettings.remove(name);
  }
  for (const [name, value] of Object.entries(await bridge.all())) {
    if (!refOfSetting(name) || settingSyncs(name)) continue;
    if ((await localSettings.get(name)) === undefined) await localSettings.set(name, value);
    await waiting.remove(name);
  }
}

export async function moveStored(sides: StoredSides): Promise<void> {
  await moveItems(sides);
  await moveSettings(sides);
}

/** Takes off every device what is kept only here now, under `path` */
export async function removeSynced(sides: StoredSides, { path, data }: StoreRef): Promise<void> {
  const isMeant = (ref: StoreRef | undefined): boolean =>
    !!ref && ref.data === data && isUnder(ref.path, path) && !goesToDevices(ref);
  for (const name of Object.keys(await sides.bridge.all())) {
    if (isMeant(refOfSetting(name))) await sides.bridge.remove(name);
  }
  for (const item of (await sides.synced?.items(sides.owner)) ?? []) {
    if (isMeant(refOfItem(item))) await sides.synced?.removeItem(item.id);
  }
  for (const { removeSynced: remove } of registeredStores()) await remove?.({ path, data });
}
