/** Publishing an update comment: changes to a post by someone who can't republish it */

import { asError, type Result } from '@stufftr/core/helpers/result';
import { AI_DRAFT_TAGS } from '@stufftr/core/nostr/aiDraft';
import { commentTags } from '@stufftr/core/nostr/comments';
import type { DisplayableEvent } from '@stufftr/core/nostr/event';
import { publishBeside } from '@stufftr/local/private';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import { type SignedEvent, signAndPublish } from '@stufftr/signer';
import { getUserRelays } from './relays';
import { addressOf } from './threads';
import { formatPrefillAsUpdateComment } from './updates';

export interface UpdateCommentInput {
  /** The post being changed */
  event: DisplayableEvent;
  manifest: NostrPostManifest;
  /** The new values by field id, and the ones the post has now */
  values: Record<string, unknown>;
  original: Record<string, unknown>;
  /** An AI wrote parts of the changes: labelled so (ADR-0029) */
  aiDraft?: boolean;
}

/**
 * Publishes the changed values as a comment on the post: a kind-1 reply to a note, a NIP-22
 * comment on anything else (on an addressable event it follows the event to its next versions).
 * The comment, or undefined when nothing changed.
 */
export async function publishUpdateComment({
  event,
  manifest,
  values,
  original,
  aiDraft,
}: UpdateCommentInput): Promise<Result<SignedEvent | undefined>> {
  const content = formatPrefillAsUpdateComment(manifest, event.kind, values, original);
  if (!event.id || !content.trim()) return { success: true, data: undefined };
  const { kind, tags } = commentTags({
    rootEventId: event.id,
    rootKind: event.kind,
    rootPubkey: event.pubkey,
    rootAddress: addressOf(event as SignedEvent),
  });
  const created_at = Math.floor(Date.now() / 1000);
  try {
    const labelled = [...tags, ...(aiDraft ? AI_DRAFT_TAGS : [])];
    const comment = { kind, tags: labelled, content, created_at, pubkey: '' };
    const relays = await getUserRelays();
    const { signedEvent } = await publishBeside(event, () => signAndPublish(comment, relays));
    return { success: true, data: signedEvent };
  } catch (error) {
    return { success: false, error: asError(error) };
  }
}
