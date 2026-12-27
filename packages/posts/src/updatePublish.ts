/** Publishing an update comment: changes to a post by someone who can't republish it */

import { asError, type Result } from '@stufftr/core/helpers/result';
import { AI_DRAFT_TAGS } from '@stufftr/core/nostr/aiDraft';
import { commentTags } from '@stufftr/core/nostr/comments';
import type { DisplayableEvent } from '@stufftr/core/nostr/event';
import { destinationOf, publishBeside } from '@stufftr/local/private';
import { entityFromAddress, refAddress } from '@stufftr/manifest/refValues';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import { updateTagsOf } from '@stufftr/manifest/updateTags';
import { runBeforePublish } from '@stufftr/plugins/publish';
import { getPublicKey, publishEvent, type SignedEvent, signAndPublish } from '@stufftr/signer';
import { getUserRelays } from './relays';
import { addressOf } from './threads';
import { changesInWords, fieldChanges } from './updateFields';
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

/** A page the user filled in in the picker, to be published with the post */
const isWritten = (value: unknown): boolean =>
  typeof value === 'object' && (value as { filled?: boolean } | null)?.filled === true;

/**
 * The values with the pages the user filled in in a picker published (a new artist's), so the
 * comment links them; other entities without a page are suggested by name. Not for a private post:
 * its pages would be public
 */
async function withWrittenPages(
  event: DisplayableEvent,
  manifest: NostrPostManifest,
  values: Record<string, unknown>
): Promise<Record<string, unknown>> {
  const listOf = (value: unknown) => (Array.isArray(value) ? value : [value]);
  const fields = manifest.fields.filter((field) => listOf(values[field.id]).some(isWritten));
  if (fields.length === 0 || destinationOf(event)) return values;
  const pubkey = await getPublicKey();
  const linked = { ...values };
  for (const field of fields) {
    const post = { ...manifest, actions: undefined, fields: [field] };
    const run = async (value: unknown) => {
      if (!isWritten(value)) return value;
      const given = { [field.id]: value };
      const { formData } = await runBeforePublish(post, given, { pubkey, publish: publishEvent });
      // Picked now: with its own address, as an entity that had a page
      const address = refAddress(formData[field.id]);
      const { displayName, externalIds } = value as Record<string, unknown>;
      return address ? { ...entityFromAddress(address), displayName, externalIds } : value;
    };
    const items: unknown[] = [];
    for (const item of listOf(values[field.id])) items.push(await run(item));
    linked[field.id] = Array.isArray(values[field.id]) ? items : items[0];
  }
  return linked;
}

/**
 * Publishes the changed values as a comment on the post: a kind-1 reply to a note, a NIP-22
 * comment on anything else. Places, people, pages and dates go in its tags (ADR-0030), with the
 * new value in words; pages written for it are published first (`withWrittenPages`). (On an addressable event it follows the event to its next versions.)
 * The comment, or undefined when nothing changed.
 */
export async function publishUpdateComment({
  event,
  manifest,
  values,
  original,
  aiDraft,
}: UpdateCommentInput): Promise<Result<SignedEvent | undefined>> {
  const linesOf = (from: Record<string, unknown>) => {
    const changes = fieldChanges(event, manifest, from, original);
    const text = formatPrefillAsUpdateComment(manifest, event.kind, from, original);
    const content = [text, ...changesInWords(manifest, changes, from)].filter(Boolean).join('\n');
    return { changes, content };
  };
  if (!event.id || !linesOf(values).content.trim()) return { success: true, data: undefined };
  const { kind, tags } = commentTags({
    rootEventId: event.id,
    rootKind: event.kind,
    rootPubkey: event.pubkey,
    rootAddress: addressOf(event as SignedEvent),
  });
  const created_at = Math.floor(Date.now() / 1000);
  try {
    const { changes, content } = linesOf(await withWrittenPages(event, manifest, values));
    const labelled = [...tags, ...updateTagsOf(changes), ...(aiDraft ? AI_DRAFT_TAGS : [])];
    const comment = { kind, tags: labelled, content, created_at, pubkey: '' };
    const relays = await getUserRelays();
    const { signedEvent } = await publishBeside(event, () => signAndPublish(comment, relays));
    return { success: true, data: signedEvent };
  } catch (error) {
    return { success: false, error: asError(error) };
  }
}
