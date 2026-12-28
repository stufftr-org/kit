/**
 * @stufftr/local - Keeping a value where the app says: on this device, in the user's synced space,
 * on Nostr, … (#713). A target (`device`, `private`, `nostr`, an app's own name) is a keeper,
 * `{ read, write }` by key, registered by whoever can reach that place: `device` (this device's
 * storage, `localStorageSettings`) is built in; `/browser` registers `private`, `nostr` and
 * each group space as `community:<id>`. Components that keep something (`@stufftr/ui`'s
 * `<str-theme-editor keep>`, wired by `/web/keep`) only name the target; the app or the manifest
 * picks it, and the user has the final say (`keepConsent`: nothing is kept outside this device
 * before they agreed).
 *
 * Framework-free bookkeeping. Expected failures (no keeper, storage refused, signer missing) are
 * results, never throws.
 */

import { asError, type Result } from '@stufftr/core/helpers/result';
import { settingsKeeper } from './keepers';
import { type KeepStorage, localStorageSettings } from './storageSettings';

export type { KeepStorage } from './storageSettings';

/** An outcome that may fail (`Result`) */
export type KeepResult<T> = Result<T>;

/**
 * Who can read what a target keeps, as the user is told before anything goes there:
 * `device` (this device only), `devices` (only the user, on their devices), `community` (the
 * members of a community), `apps` (any app the user lets decrypt their data), `app` (the app's own
 * handler: its page or backend)
 */
export type KeepReach = 'device' | 'devices' | 'community' | 'apps' | 'app';

/** Where values are kept, by key; values are JSON (anything `JSON.stringify` keeps) */
export interface Keeper {
  /** The value kept under `key`; `undefined` when nothing is */
  read: (key: string) => Promise<KeepResult<unknown>>;
  write: (key: string, value: unknown) => Promise<KeepResult<void>>;
  /** Takes out the value under `key` (optional: `removeKept` fails without it) */
  remove?: (key: string) => Promise<KeepResult<void>>;
  /**
   * Calls `onChange` when the value under `key` changes here, also by someone else (a group's
   * member, the user's other device, or sync that became ready); returns the stop. Optional: a
   * keeper only this page writes needs none
   */
  watch?: (key: string, onChange: () => void) => () => void;
  /** Several keys in one write (e.g. one signed event); default one `write` per key */
  writeAll?: (values: Readonly<Record<string, unknown>>) => Promise<KeepResult<void>>;
  /**
   * Written only on an explicit user action (a "Use for all apps" button), never as values
   * change: each write may sign, encrypt and prompt. Automatic writes stay on this device
   */
  explicit?: boolean;
  /**
   * Its keys are the settings all the user's apps share (evolustr's settings event: `theme`,
   * `language`, `fontScale`, `density`, …, and new keys as `x-<vendor>-<name>`)
   */
  shared?: boolean;
  /** Who can read it; default by its target's name (`keepReach`) */
  reach?: KeepReach;
  /**
   * Whom it shares with, for the user: the name of a community's group, as the question before
   * the first write says ("members of <group> will see this")
   */
  group?: string;
}

/** The target that is this device's storage, built in */
export const DEVICE_KEEPER = 'device';

/** Where `device` keeps values in `localStorage`: the prefix of every key */
export const LOCAL_KEEP_PREFIX = 'stufftr:kept:';

/** A result that succeeded (for keepers) */
export const kept = <T>(data: T): KeepResult<T> => ({ success: true, data });
/** A result that failed with `error` (a message, or what was thrown) */
export const failed = (error: unknown): KeepResult<never> => ({
  success: false,
  error: asError(error),
});

/** The JSON value under `key` in `storage` (`undefined`: none, or no storage) */
export function readStored(
  storage: () => KeepStorage | undefined,
  key: string
): KeepResult<unknown> {
  try {
    const raw = storage()?.getItem(key) ?? null;
    return kept(raw === null ? undefined : (JSON.parse(raw) as unknown));
  } catch (error) {
    return failed(error);
  }
}

/** Keeps `value` as JSON under `key` in `storage`; fails without storage */
export function writeStored(
  storage: () => KeepStorage | undefined,
  key: string,
  value: unknown
): KeepResult<void> {
  try {
    const store = storage();
    if (!store) return failed('No storage on this device');
    store.setItem(key, JSON.stringify(value));
    return kept(undefined);
  } catch (error) {
    return failed(error);
  }
}

/**
 * A keeper over `storage` (default this browser's `localStorage`), each value as JSON under
 * `prefix + key` (`localStorageSettings`): without storage, values last for the page
 */
export function localKeeper(
  storage?: () => KeepStorage | undefined,
  prefix = LOCAL_KEEP_PREFIX
): Keeper {
  // Only this page writes there: nothing to watch
  const { watch: _, ...keeper } = settingsKeeper(localStorageSettings(prefix, storage));
  return { ...keeper, reach: 'device' };
}

const keepers = new Map<string, Keeper>();
const listeners = new Set<() => void>();
const builtInLocal = localKeeper();

const notify = (): void => {
  for (const listener of listeners) listener();
};

/**
 * Registers how `target` keeps values (replacing one registered before); returns the function
 * that takes it out again
 */
export function registerKeeper(target: string, keeper: Keeper): () => void {
  keepers.set(target, keeper);
  notify();
  return () => {
    if (keepers.get(target) !== keeper) return;
    keepers.delete(target);
    notify();
  };
}

/** The keeper of `target`: a registered one, `device` built in; else undefined */
export const keeperOf = (target: string): Keeper | undefined =>
  keepers.get(target) ?? (target === DEVICE_KEEPER ? builtInLocal : undefined);

/** The targets there are keepers for */
export const keeperTargets = (): string[] => [...new Set([DEVICE_KEEPER, ...keepers.keys()])];

/** Calls `listener` when a keeper is registered or taken out; returns the function that stops it */
export function onKeepersChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const noKeeper = (target: string) => failed(`Nothing keeps values in "${target}"`);

/** The value kept in `target` under `key` (`undefined`: none); fails without a keeper for it */
export async function readKept(target: string, key: string): Promise<KeepResult<unknown>> {
  const keeper = keeperOf(target);
  if (!keeper) return noKeeper(target);
  try {
    return await keeper.read(key);
  } catch (error) {
    return failed(error);
  }
}

/** Keeps `value` in `target` under `key`; fails without a keeper for it */
export async function writeKept(
  target: string,
  key: string,
  value: unknown
): Promise<KeepResult<void>> {
  const keeper = keeperOf(target);
  if (!keeper) return noKeeper(target);
  try {
    return await keeper.write(key, value);
  } catch (error) {
    return failed(error);
  }
}

/** Takes out the value kept in `target` under `key`; fails without a keeper that can */
export async function removeKept(target: string, key: string): Promise<KeepResult<void>> {
  const keeper = keeperOf(target);
  if (!keeper) return noKeeper(target);
  if (!keeper.remove) return failed(`"${target}" can't take values out`);
  try {
    return await keeper.remove(key);
  } catch (error) {
    return failed(error);
  }
}

/** Keeps several values in `target` in one go (`writeAll`, else one `write` each) */
export async function writeKeptAll(
  target: string,
  values: Readonly<Record<string, unknown>>
): Promise<KeepResult<void>> {
  const keeper = keeperOf(target);
  if (!keeper) return noKeeper(target);
  try {
    if (keeper.writeAll) return await keeper.writeAll(values);
    for (const [key, value] of Object.entries(values)) {
      const written = await keeper.write(key, value);
      if (!written.success) return written;
    }
    return kept(undefined);
  } catch (error) {
    return failed(error);
  }
}
