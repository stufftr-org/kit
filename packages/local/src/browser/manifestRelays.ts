/**
 * @stufftr/local/browser - Relays named by pages, on this device (#705)
 *
 * A manifest (a page from relays, written by anyone) may name relays its elements read from
 * (`relays` of `StrPost`, `StrDashboard`, feeds, …); render's `elementProperties` uses only public
 * `wss://` ones. The reader decides for this device whether those are asked:
 *
 * - `allow` (the default): they are, instead of the reader's own.
 * - `ask`: the page reads from the reader's own relays; each named relay not yet answered is listed
 *   on the page with Connect / Don't. The answer is per relay, not per page: a relay connected once
 *   is added on every page that names it.
 *
 * Kept in `localStorage`: the mode at `stufftr:manifest-relays` (`ask`, absent for `allow`) and
 * the answers at `stufftr:manifest-relays:answers`. Without storage it is `allow` and nothing is
 * remembered. A page turns them off for itself with `manifestRelays: false` (then nothing is asked).
 */

/** Whether a page's named relays are used as they are, or asked about first */
export type ManifestRelaysMode = 'allow' | 'ask';
/** A reader's answer for one relay */
export type RelayAnswer = 'connect' | 'dont';

const MODE_KEY = 'stufftr:manifest-relays';
const ANSWERS_KEY = 'stufftr:manifest-relays:answers';
/** Fired on `window` when the mode or an answer changes in this tab (other tabs get `storage`) */
export const MANIFEST_RELAYS_EVENT = 'stufftr:manifest-relays';

const storage = (): Storage | undefined => {
  try {
    return globalThis.localStorage;
  } catch {
    return undefined; // Blocked storage (private mode, sandboxed frames)
  }
};

const changed = (): void => {
  globalThis.dispatchEvent?.(new Event(MANIFEST_RELAYS_EVENT));
};

/** The reader's choice on this device */
export const manifestRelaysMode = (): ManifestRelaysMode =>
  storage()?.getItem(MODE_KEY) === 'ask' ? 'ask' : 'allow';

/** Sets the reader's choice on this device; false when storage refused it */
export function setManifestRelaysMode(mode: ManifestRelaysMode): boolean {
  const store = storage();
  if (!store) return false;
  try {
    if (mode === 'ask') store.setItem(MODE_KEY, 'ask');
    else store.removeItem(MODE_KEY);
  } catch {
    return false; // Full or blocked storage: the mode stays as it was
  }
  changed();
  return true;
}

/** The answers given on this device, by relay URL */
export function relayAnswers(): Readonly<Record<string, RelayAnswer>> {
  try {
    const parsed: unknown = JSON.parse(storage()?.getItem(ANSWERS_KEY) ?? '{}');
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return Object.fromEntries(
      Object.entries(parsed).filter(([, answer]) => answer === 'connect' || answer === 'dont')
    ) as Record<string, RelayAnswer>;
  } catch {
    return {};
  }
}

/** Answers for one relay; no answer forgets it (it is asked again). False when storage refused it */
export function setRelayAnswer(url: string, answer?: RelayAnswer): boolean {
  const store = storage();
  if (!store) return false;
  const { [url]: _old, ...rest } = relayAnswers();
  try {
    store.setItem(ANSWERS_KEY, JSON.stringify(answer ? { ...rest, [url]: answer } : rest));
  } catch {
    return false;
  }
  changed();
  return true;
}

/** Calls `listener` when the mode or an answer changes, in this tab or another; returns the stop */
export function onManifestRelaysChange(listener: () => void): () => void {
  const target = globalThis as unknown as Partial<Window>;
  if (!target.addEventListener || !target.removeEventListener) return () => {};
  const onStorage = (e: StorageEvent) => {
    if (e.key === null || e.key === MODE_KEY || e.key === ANSWERS_KEY) listener();
  };
  target.addEventListener(MANIFEST_RELAYS_EVENT, listener);
  target.addEventListener('storage', onStorage);
  return () => {
    target.removeEventListener?.(MANIFEST_RELAYS_EVENT, listener);
    target.removeEventListener?.('storage', onStorage);
  };
}

/**
 * Of the relays a page names (already public `wss://` ones), those read on this device (`connect`,
 * all of them with `allow`) and those still to ask about (`ask`, none with `allow`)
 */
export function namedRelaysOnDevice(named: readonly string[]): {
  connect: string[];
  ask: string[];
} {
  if (manifestRelaysMode() === 'allow') return { connect: [...named], ask: [] };
  const answers = relayAnswers();
  return {
    connect: named.filter((url) => answers[url] === 'connect'),
    ask: named.filter((url) => answers[url] === undefined),
  };
}
