/**
 * @stufftr/local/browser - Relays named by pages, on this device (#705)
 *
 * A manifest (a page from relays, written by anyone) may name relays its elements read from
 * (`relays` of `StrPost`, `StrDashboard`, feeds, …); render's `elementProperties` uses only public
 * `wss://` ones. The reader decides for this device whether those are asked:
 *
 * - `allow` (the default): they are, instead of the reader's own.
 * - `ask`: the page reads from the reader's own relays; the named relays not yet answered are
 *   listed on the page to tick. The answer is per relay, not per page: a relay connected once is
 *   added on every page that names it. Relay hints in content (a mention's `nprofile`) aren't used
 *   then, and aren't asked about (`setRelayHintsAllowed` of `@stufftr/signer`).
 *
 * Kept in `localStorage`: the mode at `stufftr:manifest-relays` (`ask`, absent for `allow`) and
 * the answers at `stufftr:manifest-relays:answers`, by the relay's canonical URL
 * (`canonicalRelayUrl` of core: `wss://relay.example/` and `WSS://RELAY.EXAMPLE:443` are one). Without storage it is `allow` and nothing is
 * remembered. A page turns them off for itself with `manifestRelays: false` (then nothing is asked).
 */

/** Whether a page's named relays are used as they are, or asked about first */
export type ManifestRelaysMode = 'allow' | 'ask';
/** A reader's answer for one relay */
export type RelayAnswer = 'connect' | 'dont';

import { canonicalRelayUrl } from '@stufftr/core/nostr/relays';
import { setRelayHintsAllowed } from '@stufftr/signer';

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
      Object.entries(parsed).flatMap(([url, answer]) => {
        const canonical = canonicalRelayUrl(url);
        return canonical && (answer === 'connect' || answer === 'dont')
          ? [[canonical, answer]]
          : [];
      })
    ) as Record<string, RelayAnswer>;
  } catch {
    return {};
  }
}

/**
 * Answers for several relays at once (a page's list), `undefined` forgetting one (it is asked
 * again). False when storage refused it
 */
export function setRelayAnswers(
  answers: Readonly<Record<string, RelayAnswer | undefined>>
): boolean {
  const store = storage();
  if (!store) return false;
  const next: Record<string, RelayAnswer> = { ...relayAnswers() };
  for (const [url, answer] of Object.entries(answers)) {
    const canonical = canonicalRelayUrl(url);
    if (!canonical) continue;
    if (answer) next[canonical] = answer;
    else delete next[canonical];
  }
  try {
    store.setItem(ANSWERS_KEY, JSON.stringify(next));
  } catch {
    return false;
  }
  changed();
  return true;
}

/** Answers for one relay; no answer forgets it (it is asked again). False when storage refused it */
export const setRelayAnswer = (url: string, answer?: RelayAnswer): boolean =>
  setRelayAnswers({ [url]: answer });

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

/** What this device does with the relays a page names (`namedRelaysOnDevice`) */
export interface NamedRelaysOnDevice {
  mode: ManifestRelaysMode;
  /** Read from: all of them with `allow`; with `ask`, those answered Connect */
  connect: string[];
  /** Not answered yet (none with `allow`) */
  ask: string[];
}

/** Of the relays a page names (public `wss://` ones), those read on this device and those to ask */
export function namedRelaysOnDevice(named: readonly string[]): NamedRelaysOnDevice {
  const relays = [...new Set(named.flatMap((url) => canonicalRelayUrl(url) ?? []))];
  if (manifestRelaysMode() === 'allow') return { mode: 'allow', connect: relays, ask: [] };
  const answers = relayAnswers();
  return {
    mode: 'ask',
    connect: relays.filter((url) => answers[url] === 'connect'),
    ask: relays.filter((url) => answers[url] === undefined),
  };
}

// Profile lookups use content's relay hints only while the device allows a page's relays
setRelayHintsAllowed(() => manifestRelaysMode() !== 'ask');
