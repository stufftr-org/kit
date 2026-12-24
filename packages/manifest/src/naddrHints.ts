/**
 * The relays to read an `naddr1…`'s manifest from (#705): the given ones and the address's own
 * relay hints
 */

import { naddrRelays } from '@stufftr/core/nostr/nip19';
import { publicRelayUrls } from '@stufftr/core/nostr/relays';
import { DEFAULT_RELAYS, relayHintsAllowed } from '@stufftr/signer';

/**
 * `relays` (default the defaults) with the hints of `ref`, taken as relays a page names (review
 * 6472229869): public `wss://` only, none while the device asks about them (`relayHintsAllowed`).
 * `relays` as given when there are none
 */
export function withHints(ref: string, relays: string[] | undefined): string[] | undefined {
  const hints = ref.startsWith('naddr1') ? publicRelayUrls(naddrRelays(ref)) : [];
  if (hints.length === 0 || !relayHintsAllowed()) return relays;
  return [...new Set([...(relays ?? DEFAULT_RELAYS), ...hints])];
}
