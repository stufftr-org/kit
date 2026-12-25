/**
 * Registers this package's keepers (`registerKeeper`), so a
 * component that keeps something (`<str-theme-editor keep="nostr">`) finds them by name:
 * `private` (a settings store; `startEvolustrSync()` registers its own) and `nostr` (the
 * settings all the user's apps share, evolustr's settings event, with the page's signer and the
 * user's relays; written only on the user's explicit action).
 */

import {
  fetchEvents,
  getPublishRelays,
  pageSigner,
  publishToRelays,
  type SignedEvent,
} from '@stufftr/signer';
import { registerKeeper } from '../keep';
import { type NostrKeeperOptions, nostrKeeper, settingsKeeper } from '../keepers';
import type { SettingsStore } from '../settings';
import { isSharedSetting } from '../sharedSettings';

/** The target of the user's private space */
export const PRIVATE_SPACE_KEEPER = 'private';

/** The target of the user's own settings on Nostr */
export const NOSTR_KEEPER = 'nostr';

/**
 * Keeps values in `store` as `target` (default `private`), each as the setting `prefix +
 * key`; returns the function that takes it out again
 */
export const registerSettingsKeeper = (
  store: SettingsStore,
  target = PRIVATE_SPACE_KEEPER,
  prefix = ''
): (() => void) => registerKeeper(target, settingsKeeper(store, prefix));

/** The page's signer (NIP-07) and the user's relays, as the Nostr keeper uses them */
export const pageNostrKeeperOptions = (): NostrKeeperOptions => ({
  signer: pageSigner({
    cantEncrypt: "The signer can't encrypt (NIP-44): the setting isn't kept on Nostr",
  }),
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
 * bunker's account) with `options`. Writes only keys a component registered
 * (`isSharedSetting`, always: an `allowed` in `options` is replaced). Returns the function that
 * takes it out again
 */
export const registerNostrKeeper = (
  options: NostrKeeperOptions = pageNostrKeeperOptions(),
  target = NOSTR_KEEPER
): (() => void) => registerKeeper(target, nostrKeeper({ ...options, allowed: isSharedSetting }));
