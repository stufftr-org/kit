/**
 * The relays to read an `naddr1…`'s manifest from (#705): the given ones and the address's own
 * relay hints
 */

import { formatAddress, parseAddress } from '@stufftr/core/nostr/address';
import { naddrRelays } from '@stufftr/core/nostr/nip19';
import { publicRelayUrls } from '@stufftr/core/nostr/relays';
import { allowedRelayHints, DEFAULT_RELAYS } from '@stufftr/signer';
import { splitPostTypeRef } from './postTypeRef';

/**
 * The public `wss://` relays an `naddr1…` names, also one with an element (`naddr1…#post`); none
 * for any other reference, nor for a damaged link, which names nothing to read there
 */
export function naddrHints(ref: string | undefined): string[] {
  const { address } = splitPostTypeRef(ref ?? '');
  return address.startsWith('naddr1') && parseAddress(address)
    ? publicRelayUrls(naddrRelays(address))
    : [];
}

/** A reference without the relays it names: an `naddr1…` as its plain address, its element kept */
export function withoutHints(ref: string): string {
  const { address, part } = splitPostTypeRef(ref);
  const parts = address.startsWith('naddr1') ? parseAddress(address) : undefined;
  if (!parts) return ref;
  return part ? `${formatAddress(parts)}#${part}` : formatAddress(parts);
}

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
