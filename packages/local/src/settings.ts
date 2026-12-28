/**
 * App settings, kept on the device or synced between the user's own devices (#466). The app
 * decides which settings sync (`splitSettings`). Settings named like a key or password sync too
 * (encrypted), with a warning, and the user can keep each on this device (`looksSecret`); a
 * Nostr secret key never does (`isSafeSetting`): the signer keeps it.
 */

import { fail, ok, type Result } from '@stufftr/core/helpers/result';

/** A setting's value: anything JSON can hold */
export type SettingValue =
  string | number | boolean | null | SettingValue[] | { [key: string]: SettingValue };

export interface SettingsStore {
  get: (name: string) => Promise<SettingValue | undefined>;
  /** Every setting, by name */
  all: () => Promise<Record<string, SettingValue>>;
  set: (name: string, value: SettingValue) => Promise<Result<void>>;
  remove: (name: string) => Promise<void>;
  /** Calls `listener` when settings change (here or, for a synced store, on another device) */
  subscribe: (listener: () => void) => () => void;
}

const SECRET_NAME =
  /(nsec|secret|private|password|passphrase|mnemonic|seed|token|api[-_]?key|recovery)/i;
const NOSTR_KEY = /\b(nsec1|ncryptsec1)[0-9a-z]+/i;

/**
 * Named like a key or secret (an API key, a password, a token): it syncs encrypted, and the sync
 * element warns and lets the user keep it on this device
 */
export const looksSecret = (name: string): boolean =>
  // A kept value's name says where it's kept (`<page>#private:/<pointer>`): not a secret by that
  SECRET_NAME.test(name.replace('#private:', '#'));

/** Whether a setting may sync: any value but one holding a Nostr secret key (`nsec1…`, `ncryptsec1…`) */
export const isSafeSetting = (_name: string, value: SettingValue): boolean =>
  !NOSTR_KEY.test(JSON.stringify(value));

/** Settings in memory (tests, servers) */
export function memorySettings(): SettingsStore {
  const values = new Map<string, SettingValue>();
  const listeners = new Set<() => void>();
  const changed = () => {
    for (const listener of listeners) listener();
  };
  return {
    get: async (name) => values.get(name),
    all: async () => Object.fromEntries(values),
    set: async (name, value) => {
      values.set(name, value);
      changed();
      return ok(undefined);
    },
    remove: async (name) => {
      values.delete(name);
      changed();
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

/** Which settings sync, by name */
export type SyncsSetting = (name: string) => boolean;

/**
 * One settings store over a local and a synced one: settings the app syncs (`syncs`) go to the
 * synced store, the others stay local. A value holding a Nostr secret key is refused (`set`
 * fails)
 */
export function splitSettings(
  local: SettingsStore,
  synced: SettingsStore,
  syncs: SyncsSetting
): SettingsStore {
  const storeFor = (name: string) => (syncs(name) ? synced : local);
  return {
    get: (name) => storeFor(name).get(name),
    all: async () => {
      const [mine, shared] = await Promise.all([local.all(), synced.all().catch(() => ({}))]);
      const pick = (from: Record<string, SettingValue>, wanted: boolean) =>
        Object.fromEntries(Object.entries(from).filter(([name]) => syncs(name) === wanted));
      return { ...pick(mine, false), ...pick(shared, true) };
    },
    set: async (name, value) => {
      if (syncs(name) && !isSafeSetting(name, value)) {
        return fail(`"${name}" holds a Nostr secret key: it can't sync`);
      }
      return storeFor(name).set(name, value);
    },
    remove: (name) => storeFor(name).remove(name),
    subscribe: (listener) => {
      const stops = [local.subscribe(listener), synced.subscribe(listener)];
      return () => {
        for (const stop of stops) stop();
      };
    },
  };
}
