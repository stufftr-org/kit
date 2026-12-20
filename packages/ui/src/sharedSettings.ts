/**
 * @stufftr/ui - The settings a component may write to the settings all the user's apps share
 * (`Keeper.shared`: evolustr's settings event, the `nostr` target; Q31 on #713). Any app the user
 * lets decrypt reads that event, so only harmless preferences belong there: a component registers
 * each key it writes with a short description of what it holds (a list someone looked at, not a
 * key's shape), and a key that isn't registered is refused (`shareKept`, and the Nostr keeper of
 * `@stufftr/local/browser`, which checks `isSharedSetting`). Today the theme editor's `theme` and
 * `x-stufftr-theme` (`registerThemeSettings`). Framework-free module state.
 */

/** A key a component writes to the shared settings, and what it holds (for the user) */
export interface SharedSetting {
  key: string;
  /** What the value is, in a few words (shown when the user is asked) */
  description: string;
}

// Module state: the keys registered on this page
const registered = new Map<string, SharedSetting>();

/**
 * Registers `key` as one a component writes to the shared settings, replacing a registration
 * before; returns the function that takes it out again
 */
export function registerSharedSetting(key: string, description: string): () => void {
  const setting: SharedSetting = { key, description };
  registered.set(key, setting);
  return () => {
    if (registered.get(key) === setting) registered.delete(key);
  };
}

/** The registration of `key`; undefined when no component registered it */
export const sharedSettingOf = (key: string): SharedSetting | undefined => registered.get(key);

/** Whether a component registered `key` for the shared settings */
export const isSharedSetting = (key: string): boolean => registered.has(key);

/** Every registered key, by key */
export const sharedSettings = (): SharedSetting[] =>
  [...registered.values()].sort((a, b) => a.key.localeCompare(b.key));
