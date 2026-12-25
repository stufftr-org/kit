/**
 * @stufftr/core/nostr - Nostr events and tags (NIP-01)
 */

/**
 * A Nostr event tag (array format as per NIP-01).
 * First element is the tag name, subsequent elements are values.
 */
export type NostrTag = [string, ...string[]];

/**
 * An unsigned Nostr event ready for signing.
 * This follows NIP-01 structure before the signature is added.
 *
 * @property kind - Event kind number
 * @property created_at - Unix timestamp
 * @property tags - Array of tags
 * @property content - String content (may be JSON for structured events)
 * @property pubkey - Public key (may be empty string before signing)
 */
export interface UnsignedNostrEvent {
  kind: number;
  created_at: number;
  tags: NostrTag[];
  content: string;
  pubkey: string;
}

/**
 * A Nostr event that may or may not have been signed.
 * Signed events additionally carry `id` and `sig`.
 */
export type DisplayableEvent = UnsignedNostrEvent & { id?: string; sig?: string };

/** A pubkey that is nobody's: stands in for the author of events only looked at, never signed */
export const NOBODY_PUBKEY = '0'.repeat(64);

/** A deletion request (NIP-09) */
export const DELETION_KIND = 5;
