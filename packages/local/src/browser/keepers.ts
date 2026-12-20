/**
 * Registers this package's keepers with `@stufftr/ui`'s registry (`registerKeeper`), so a
 * component that keeps something (`<str-theme-editor keep="nostr">`) finds them by name:
 * `space:private` (a settings store; `startEvolustrSync()` registers its own) and `nostr` (the
 * settings all the user's apps share, evolustr's settings event, with the page's signer and the
 * user's relays; written only on the user's explicit action).
 */

import {
  fetchEvents,
  getPublicKey,
  getPublishRelays,
  publishToRelays,
  type SignedEvent,
  signEvent,
} from '@stufftr/signer';
import { isSharedSetting, registerKeeper } from '@stufftr/ui';
import { type NostrKeeperOptions, nostrKeeper, settingsKeeper } from '../keepers';
import type { SettingsStore } from '../settings';

/** The target of the user's private space */
export const PRIVATE_SPACE_KEEPER = 'space:private';

/** The target of the user's own settings on Nostr */
export const NOSTR_KEEPER = 'nostr';

/**
 * Keeps values in `store` as `target` (default `space:private`), each as the setting `prefix +
 * key`; returns the function that takes it out again
 */
export const registerSettingsKeeper = (
  store: SettingsStore,
  target = PRIVATE_SPACE_KEEPER,
  prefix = ''
): (() => void) => registerKeeper(target, settingsKeeper(store, prefix));

interface Nip44 {
  encrypt: (pubkey: string, plaintext: string) => Promise<string>;
  decrypt: (pubkey: string, ciphertext: string) => Promise<string>;
}

const pageNip44 = (): Nip44 => {
  const nip44 = (globalThis as { nostr?: { nip44?: Nip44 } }).nostr?.nip44;
  if (!nip44) throw new Error("The signer can't encrypt (NIP-44): the setting isn't kept on Nostr");
  return nip44;
};

/** The page's signer (NIP-07) and the user's relays, as the Nostr keeper uses them */
export const pageNostrKeeperOptions = (): NostrKeeperOptions => ({
  signer: {
    getPublicKey,
    signEvent: async (event) =>
      signEvent({ ...event, pubkey: await getPublicKey() }, { exact: true }),
    nip44: {
      encrypt: (pubkey, text) => pageNip44().encrypt(pubkey, text),
      decrypt: (pubkey, text) => pageNip44().decrypt(pubkey, text),
    },
  },
  fetch: async (filter, pubkey) =>
    fetchEvents(filter, await getPublishRelays(pubkey), { waitForAll: true }),
  publish: async (event: SignedEvent) => {
    const sent = await publishToRelays(event, await getPublishRelays(event.pubkey));
    if (sent.success === 0) throw new Error('No relay accepted the setting');
  },
});

/**
 * Keeps values on Nostr as `nostr`: the settings all the user's apps share (evolustr's settings
 * event, encrypted to themselves). Default the page's signer (NIP-07) and relays; any signer (a
 * bunker's account) with `options`. Writes only keys a component registered with `@stufftr/ui`
 * (`isSharedSetting`, always: an `allowed` in `options` is replaced). Returns the function that
 * takes it out again
 */
export const registerNostrKeeper = (
  options: NostrKeeperOptions = pageNostrKeeperOptions(),
  target = NOSTR_KEEPER
): (() => void) => registerKeeper(target, nostrKeeper({ ...options, allowed: isSharedSetting }));
