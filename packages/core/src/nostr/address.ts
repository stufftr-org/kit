/**
 * @stufftr/core/nostr/address - An addressable event's address (`<kind>:<pubkey>:<d-tag>`, NIP-01's
 * `a` tag value): the one strict parser (#705). The kind is a number, the pubkey 64 hex characters,
 * the d-tag the rest (it may hold `:`, and may be empty, as replaceable events' is); a NIP-19
 * `naddr1…` is read too.
 */

import { decodeNaddr } from './nip19';

/** An address's parts */
export interface AddressParts {
  kind: number;
  pubkey: string;
  d: string;
}

/** An address's (or an `naddr`'s) parts; undefined when it isn't one */
export function parseAddress(address: string): AddressParts | undefined {
  const plain = address.startsWith('naddr1') ? decodeNaddr(address) : address;
  const match = plain?.match(/^(\d+):([0-9a-f]{64}):(.*)$/s);
  if (!match) return undefined;
  return { kind: Number(match[1]), pubkey: match[2] ?? '', d: match[3] ?? '' };
}

/** The address of these parts */
export const formatAddress = ({ kind, pubkey, d }: AddressParts): string =>
  `${kind}:${pubkey}:${d}`;
