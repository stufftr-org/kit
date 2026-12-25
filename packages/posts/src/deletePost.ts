/**
 * Deleting one's own post (Q40.4 on #560): a NIP-09 deletion request, published where the post
 * is: to the relays, or to the private space it was shared in (`publishBeside`), whose readers
 * then leave it out (`withoutDeleted` of `@stufftr/local`). An addressable post is deleted by its
 * address too, so its later versions go with it. Drafts and queued posts are the outbox's
 * (`remove`), not this.
 */

import { asError, type Result } from '@stufftr/core/helpers/result';
import { linkAddressOf } from '@stufftr/core/nostr/address';
import type { NostrTag, UnsignedNostrEvent } from '@stufftr/core/nostr/event';
import { DELETION_KIND } from '@stufftr/core/nostr/event';
import { destinationOf, publishBeside } from '@stufftr/local/private';
import { getPublicKey, knownPublicKey, type SignedEvent, signAndPublish } from '@stufftr/signer';

/** Whether the signed-in user (as known, without asking the signer) wrote the post */
export const isOwnPost = (event: { pubkey: string }): boolean =>
  !!event.pubkey && knownPublicKey() === event.pubkey;

/** The deletion request of `event` (NIP-09): its id and kind, and its address when it has one */
export function deletionRequest(
  event: SignedEvent,
  now = Math.floor(Date.now() / 1000)
): UnsignedNostrEvent {
  const address = linkAddressOf(event);
  const addressTags: NostrTag[] = address ? [['a', address]] : [];
  return {
    kind: DELETION_KIND,
    pubkey: event.pubkey,
    content: '',
    created_at: now,
    tags: [['e', event.id], ...addressTags, ['k', String(event.kind)]],
  };
}

/**
 * Asks for `event` to be deleted where it is (to relays: the author's write relays, or `relays`);
 * its author only. The deletion request as published, or why it wasn't (another author, no relay
 * took it)
 */
export async function deletePost(
  event: SignedEvent,
  relays?: string[]
): Promise<Result<SignedEvent>> {
  try {
    if ((await getPublicKey()) !== event.pubkey) {
      return { success: false, error: new Error('Only its author can delete it') };
    }
    const request = deletionRequest(event);
    const { signedEvent, publishResults } = await publishBeside(event, () =>
      signAndPublish(request, relays)
    );
    // In a space nothing goes to a relay: the space kept it (else `publishBeside` throws)
    const kept = destinationOf(event) !== '' || publishResults.success > 0;
    return kept
      ? { success: true, data: signedEvent }
      : { success: false, error: new Error('No relay accepted it') };
  } catch (error) {
    return { success: false, error: asError(error) };
  }
}
