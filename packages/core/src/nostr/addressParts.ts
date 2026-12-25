/**
 * @stufftr/core/nostr - An address as a tag holds it (`<kind>:<pubkey>:<d-tag>`) in parts, without
 * NIP-19: the base of `address` and `nip19`
 */

/** An address's parts */
export interface AddressParts {
  kind: number;
  pubkey: string;
  d: string;
}

/**
 * The parts of an address as a tag holds it; undefined for anything else, an `naddr1…` too
 * (`parseAddress` reads that)
 */
export function addressParts(address: string): AddressParts | undefined {
  const match = address.match(/^(\d+):([0-9a-f]{64}):(.*)$/s);
  if (!match) return undefined;
  return { kind: Number(match[1]), pubkey: match[2] ?? '', d: match[3] ?? '' };
}
