/**
 * Settings that go to this device until the synced store is ready, then to it; back to this
 * device when sync pauses (the user signed out). Those waiting here go to the first account that
 * attaches, and leave this device: the next account doesn't get them too (#789). With a `copy`,
 * this device also keeps what the synced store has, so it shows while sync connects (#1009).
 */

import { ok } from '@stufftr/core/helpers/result';
import { looksSecret, memorySettings, type SettingsStore, type SyncsSetting } from '../settings';
import { type Settler, settler } from '../settle';

/** What this device keeps of the synced settings */
export interface SettingsCopy {
  /** The values as the synced store had them last; never one named like a secret */
  values: SettingsStore;
  /** The names removed here since */
  removed: SettingsStore;
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const clear = async (store: SettingsStore) => {
  for (const name of Object.keys(await store.all())) await store.remove(name);
};

export const deferredSettings = (
  local: SettingsStore,
  first: SettingsCopy = { values: memorySettings(), removed: memorySettings() },
  settle: Settler = settler(0)
) => {
  /** The copy in use: the signed-in account's */
  let copy = first;
  let target: SettingsStore | undefined;
  const listeners = new Set<() => void>();
  /** The listeners' subscriptions to the synced store, ended when sync pauses */
  const attached: (() => void)[] = [];

  /** Until the synced store is ready: what was set here since, over the copy */
  const waiting: Omit<SettingsStore, 'subscribe'> = {
    get: async (name) => {
      const mine = await local.get(name);
      if (mine !== undefined || (await copy.removed.get(name)) !== undefined) return mine;
      return copy.values.get(name);
    },
    all: async () => {
      const removed = await copy.removed.all();
      const kept = Object.entries(await copy.values.all()).filter(
        ([name]) => removed[name] === undefined
      );
      return { ...Object.fromEntries(kept), ...(await local.all()) };
    },
    set: async (name, value) => {
      await copy.removed.remove(name);
      return local.set(name, value);
    },
    remove: async (name) => {
      // The copy keeps the value until the synced store is seen, to tell whether it changed there
      if ((await copy.values.get(name)) !== undefined) await copy.removed.set(name, true);
      await local.remove(name);
    },
  };

  /** What was set here last goes to the synced store; one it doesn't take waits here */
  const move = async (name: string) => {
    const value = await local.get(name);
    if (!target || value === undefined) return;
    if (!same(await target.get(name), value)) await target.set(name, value);
    if (same(await local.get(name), value)) await local.remove(name);
  };

  const store: SettingsStore = {
    get: async (name) => {
      const mine = await local.get(name);
      // Looked at after the wait: sync may have paused meanwhile (#1116)
      return mine ?? (target ?? waiting).get(name);
    },
    all: async () => (target ? { ...(await target.all()), ...(await local.all()) } : waiting.all()),
    set: async (name, value) => {
      if (same(await store.get(name), value)) return ok(undefined);
      const set = await waiting.set(name, value);
      if (target) await settle.settle(name, () => move(name).catch(() => {}));
      return set;
    },
    remove: async (name) => {
      if (!target) return waiting.remove(name);
      settle.drop(name);
      await local.remove(name);
      if (!target) return waiting.remove(name);
      await target.remove(name).catch(() => waiting.remove(name));
    },
    subscribe: (listener) => {
      listeners.add(listener);
      const stop = target?.subscribe(listener);
      return () => {
        listeners.delete(listener);
        stop?.();
      };
    },
  };

  /** The copy as `synced` is now */
  const refresh = async (synced: SettingsStore) => {
    const { values } = copy;
    const [now, held] = [await synced.all(), await values.all()];
    if (target !== synced) return;
    for (const [name, value] of Object.entries(now)) {
      if (!looksSecret(name) && !same(held[name], value)) await values.set(name, value);
    }
    for (const name of Object.keys(held)) {
      if (now[name] === undefined) await values.remove(name);
    }
  };

  /**
   * What was set or removed here before sync was ready goes to `synced`, unless another device
   * changed it since
   */
  const moveOver = async (synced: SettingsStore, syncs: SyncsSetting) => {
    const have = await synced.all();
    const before = await copy.values.all();
    const isUnchanged = (name: string) =>
      have[name] === undefined || same(have[name], before[name]);
    for (const [name, value] of Object.entries(await local.all())) {
      if (!syncs(name)) continue;
      if (isUnchanged(name)) await synced.set(name, value);
      await local.remove(name);
    }
    for (const name of Object.keys(await copy.removed.all())) {
      if (have[name] !== undefined && isUnchanged(name)) await synced.remove(name);
      await copy.removed.remove(name);
    }
  };

  const attach = async (synced: SettingsStore, syncs: SyncsSetting) => {
    await moveOver(synced, syncs);
    target = synced;
    let refreshing = Promise.resolve();
    const update = () => {
      refreshing = refreshing.then(() => refresh(synced)).catch(() => {});
    };
    attached.push(synced.subscribe(update));
    update();
    for (const listener of listeners) {
      attached.push(synced.subscribe(listener));
      listener();
    }
  };
  /** Back to this device's store (sync paused, or opens again) */
  const detach = () => {
    target = undefined;
    for (const stop of attached.splice(0)) stop();
    for (const listener of listeners) listener();
  };
  /** Another account's copy from now on; only while the synced store isn't attached */
  const use = (next: SettingsCopy) => {
    copy = next;
    for (const listener of listeners) listener();
  };
  /** Takes a copy (default the one in use) off this device */
  const forget = async (from: SettingsCopy = copy) => {
    await clear(from.values);
    await clear(from.removed);
  };
  return { store, attach, detach, use, forget };
};
