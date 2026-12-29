/**
 * @stufftr/core/nostr/address - An addressable event's address (`<kind>:<pubkey>:<d-tag>`, NIP-01's
 * `a` tag value): the one strict parser (#705). The kind is a number, the pubkey 64 hex characters,
 * the d-tag the rest (it may hold `:`, and may be empty, as replaceable events' is); a NIP-19
 * `naddr1…` is read too.
 */

import { type AddressParts, addressParts } from './addressParts';
import { decodeNaddr } from './nip19';
import { dTagOf } from './tags';

export { type AddressParts, addressParts } from './addressParts';

/** An address's (or an `naddr`'s) parts; undefined when it isn't one */
export function parseAddress(address: string): AddressParts | undefined {
  const plain = address.startsWith('naddr1') ? decodeNaddr(address) : address;
  return plain === undefined ? undefined : addressParts(plain);
}

/** The address of these parts */
export const formatAddress = ({ kind, pubkey, d }: AddressParts): string =>
  `${kind}:${pubkey}:${d}`;

/** Replaceable kinds (NIP-01: 0, 3, 10000–19999): one event per author and kind */
export const isReplaceableKind = (kind: number): boolean =>
  kind === 0 || kind === 3 || (kind >= 10000 && kind < 20000);

/** Ephemeral kinds (NIP-01: 20000–29999): not meant to be kept */
export const isEphemeralKind = (kind: number): boolean => kind >= 20000 && kind < 30000;

/** Addressable kinds (NIP-01: 30000–39999): one event per author, kind and `d` tag */
export const isAddressableKind = (kind: number): boolean => kind >= 30000 && kind < 40000;

/** The parts of an event its address is made of */
export interface AddressedEvent {
  kind: number;
  pubkey: string;
  tags: readonly (readonly string[])[];
}

/**
 * The address whose newest event stands (NIP-01): `<kind>:<pubkey>:<d-tag>` for an addressable
 * event (without a `d` tag, an empty one), `<kind>:<pubkey>:` for a replaceable one; undefined for
 * other kinds
 */
export const addressOfEvent = (event: AddressedEvent): string | undefined => {
  const { kind, pubkey } = event;
  if (isAddressableKind(kind)) return formatAddress({ kind, pubkey, d: dTagOf(event) ?? '' });
  return isReplaceableKind(kind) ? formatAddress({ kind, pubkey, d: '' }) : undefined;
};

/**
 * The address to link an event by: an addressable event's that has a `d` tag; undefined for the
 * others, which are linked by id
 */
export const linkAddressOf = (event: AddressedEvent): string | undefined =>
  isAddressableKind(event.kind) && dTagOf(event) !== undefined ? addressOfEvent(event) : undefined;
