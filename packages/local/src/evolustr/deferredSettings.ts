/**
 * Settings that go to this device until the synced store is ready, then to it; back to this
 * device when sync pauses (the user signed out). Those waiting here go to the first account that
 * attaches, and leave this device: the next account doesn't get them too (#789)
 */

import type { SettingsStore, SettingValue, SyncsSetting } from '../settings';

export const deferredSettings = (local: SettingsStore) => {
  let target: SettingsStore | undefined;
  const listeners = new Set<() => void>();
  /** The listeners' subscriptions to the synced store, ended when sync pauses */
  const attached: (() => void)[] = [];
  const store: SettingsStore = {
    get: (name) => (target ?? local).get(name),
    all: () => (target ?? local).all(),
    set: (name, value) => (target ?? local).set(name, value),
    remove: (name) => (target ?? local).remove(name),
    subscribe: (listener) => {
      listeners.add(listener);
      const stop = target?.subscribe(listener);
      return () => {
        listeners.delete(listener);
        stop?.();
      };
    },
  };
  const attach = async (synced: SettingsStore, syncs: SyncsSetting) => {
    // What was set here before sync was ready moves over, unless another device has it
    const have = await synced.all();
    const mine = await local.all();
    for (const [name, value] of Object.entries(mine) as [string, SettingValue][]) {
      if (!syncs(name)) continue;
      if (have[name] === undefined) await synced.set(name, value);
      await local.remove(name);
    }
    target = synced;
    for (const listener of listeners) {
      attached.push(synced.subscribe(listener));
      listener();
    }
  };
  /** Back to this device's store (sync paused) */
  const detach = () => {
    target = undefined;
    for (const stop of attached.splice(0)) stop();
    for (const listener of listeners) listener();
  };
  return { store, attach, detach };
};
