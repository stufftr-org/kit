/** Publishing an update comment: changes to a post by someone who can't republish it */

import { asError, type Result } from '@stufftr/core/helpers/result';
import { AI_DRAFT_TAGS } from '@stufftr/core/nostr/aiDraft';
import { commentTags } from '@stufftr/core/nostr/comments';
import type { DisplayableEvent } from '@stufftr/core/nostr/event';
import { destinationOf, publishBeside } from '@stufftr/local/private';
import { entityFromAddress, refAddress } from '@stufftr/manifest/refValues';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import { publishSteps, runBeforePublish, stepEnabled } from '@stufftr/plugins/publish';
import { getPublicKey, publishEvent, type SignedEvent, signAndPublish } from '@stufftr/signer';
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
  /**
   * The user's choices for the post type's actions that sign events, by step id: those ticked run
   * first (a venue's page) and the comment links what they made. Not asked: none runs
   */
  choices?: Record<string, boolean>;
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

type Values = Record<string, unknown>;

/** The post type's actions the user ticked; none for a private post: what they make is public */
const tickedActions = ({ event, manifest, values, choices }: UpdateCommentInput) =>
  !choices || destinationOf(event)
    ? []
    : publishSteps(manifest, values, 'beforePublish').flatMap((step) =>
        step.declared && step.field && stepEnabled(step, choices)
          ? [{ declared: step.declared, field: step.field }]
          : []
      );

/** The values with what the ticked actions linked, e.g. a venue with its new page */
async function withActions(
  manifest: NostrPostManifest,
  values: Values,
  actions: ReturnType<typeof tickedActions>,
  choices?: Record<string, boolean>
): Promise<Values> {
  if (actions.length === 0) return values;
  const options = { pubkey: await getPublicKey(), publish: publishEvent, choices: choices ?? {} };
  let linked = values;
  for (const { declared, field } of actions) {
    // This action only: fields' own steps would make pages nobody asked for (`withWrittenPages`)
    const post = { ...manifest, actions: [declared], fields: [field] };
    const given = { [field.id]: linked[field.id] };
    const { formData } = await runBeforePublish(post, given, options);
    linked = { ...linked, [field.id]: formData[field.id] };
  }
  return linked;
}

/**
 * Publishes the changed values as a comment on the post: a kind-1 reply to a note, a NIP-22
 * comment on anything else. A line per changed field, places, people and pages with links (ADR-0030);
 * pages written for it (`withWrittenPages`) and the actions ticked (`choices`) are published first. (On an addressable event it
 * follows the event to its next versions.)
 * The comment, or undefined when nothing changed.
 */
export async function publishUpdateComment(
  input: UpdateCommentInput
): Promise<Result<SignedEvent | undefined>> {
  const { event, manifest, values, original, aiDraft } = input;
  const linesOf = (from: Record<string, unknown>) =>
    formatPrefillAsUpdateComment(manifest, event.kind, from, original);
  const actions = tickedActions(input);
  const nothing = { success: true, data: undefined } as const;
  if (!event.id || (!linesOf(values).trim() && actions.length === 0)) return nothing;
  const { kind, tags } = commentTags({
    rootEventId: event.id,
    rootKind: event.kind,
    rootPubkey: event.pubkey,
    rootAddress: addressOf(event as SignedEvent),
  });
  const created_at = Math.floor(Date.now() / 1000);
  try {
    const written = await withWrittenPages(event, manifest, values);
    const content = linesOf(await withActions(manifest, written, actions, input.choices));
    // An action that made nothing new, e.g. the venue's page is linked already
    if (!content.trim()) return nothing;
    const labelled = [...tags, ...(aiDraft ? AI_DRAFT_TAGS : [])];
    const comment = { kind, tags: labelled, content, created_at, pubkey: '' };
    const relays = await getUserRelays();
    const { signedEvent } = await publishBeside(event, () => signAndPublish(comment, relays));
    return { success: true, data: signedEvent };
  } catch (error) {
    return { success: false, error: asError(error) };
  }
}
