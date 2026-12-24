/**
 * The relays to read an `naddr1…`'s manifest from (#705): the given ones and the address's own
 * relay hints
 */

import { naddrRelays } from '@stufftr/core/nostr/nip19';
import { publicRelayUrls } from '@stufftr/core/nostr/relays';
import { allowedRelayHints, DEFAULT_RELAYS } from '@stufftr/signer';

/** The public `wss://` relays an `naddr1…` names; none for any other reference */
export const naddrHints = (ref: string | undefined): string[] =>
  ref?.startsWith('naddr1') ? publicRelayUrls(naddrRelays(ref)) : [];

/**
 * `relays` (default the defaults) with the hints of `ref`, taken as relays a page names (review
 * 6472229869): those the device reads from (`allowedRelayHints`). `relays` as given when there
 * are none
 */
export function withHints(ref: string, relays: string[] | undefined): string[] | undefined {
  const named = naddrHints(ref);
  const hints = named.length > 0 ? allowedRelayHints(named) : [];
  if (hints.length === 0) return relays;
  return [...new Set([...(relays ?? DEFAULT_RELAYS), ...hints])];
}
