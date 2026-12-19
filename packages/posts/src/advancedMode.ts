/**
 * The device's advanced mode (#598, ADR-0020), in `@stufftr/posts/browser`
 *
 * In normal mode a manifest may only publish the allowed kinds, and no custom `d` tag on 30078
 * (`kindPolicy`). Advanced mode lifts both, for people who build manifests. It is a setting of
 * this device (`localStorage`, `stufftr:advanced-mode`), so every `StrPost` on the site follows it.
 * Only the user turns it on: a page or a preset (data) can't, since it lifts a safety check (Q22 on
 * #698). Without `localStorage` (a server, a test) it is off.
 */

const KEY = 'stufftr:advanced-mode';
/** Fired on `window` when it changes in this tab (other tabs get `storage`) */
export const ADVANCED_MODE_EVENT = 'stufftr:advanced-mode';

const storage = (): Storage | undefined => {
  try {
    return globalThis.localStorage;
  } catch {
    return undefined; // Blocked storage (private mode, sandboxed frames)
  }
};

/** Whether advanced mode is on on this device */
export const advancedMode = (): boolean => storage()?.getItem(KEY) === 'on';

/** Turns advanced mode on or off on this device */
export function setAdvancedMode(on: boolean): void {
  const store = storage();
  if (!store) return;
  try {
    if (on) store.setItem(KEY, 'on');
    else store.removeItem(KEY);
  } catch {
    return; // Full or blocked storage: the mode stays as it was
  }
  globalThis.dispatchEvent?.(new Event(ADVANCED_MODE_EVENT));
}

/** Calls `listener` when advanced mode changes, here or in another tab; returns its stop */
export function onAdvancedModeChange(listener: (on: boolean) => void): () => void {
  if (typeof globalThis.addEventListener !== 'function') return () => {};
  const changed = (event: Event) => {
    // A `storage` event of another key (`key` null: the storage was cleared)
    const key = 'key' in event ? event.key : undefined;
    if (key !== undefined && key !== null && key !== KEY) return;
    listener(advancedMode());
  };
  globalThis.addEventListener(ADVANCED_MODE_EVENT, changed);
  globalThis.addEventListener('storage', changed);
  return () => {
    globalThis.removeEventListener(ADVANCED_MODE_EVENT, changed);
    globalThis.removeEventListener('storage', changed);
  };
}
