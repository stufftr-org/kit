/** Concord's events as the chat's messages: only edits have another kind (CORD-02, Appendix B) */

import { edit, type Rumor } from '@stufftr/chat';
import { DELETION_KIND } from '@stufftr/core/nostr/event';

export const CONCORD_TEXT_KIND = 9;
const REACTION_KIND = 7;
/** A message's new text, by its author */
export const CONCORD_EDIT_KIND = 3302;

/** What is read of a channel. Threaded replies (1111) aren't yet (#539, Q8). */
export const READ_KINDS = [CONCORD_TEXT_KIND, REACTION_KIND, DELETION_KIND, CONCORD_EDIT_KIND];

/** The event as the chat knows it; its id stays, as others refer to it */
export const fromConcord = ({ id, pubkey, created_at, kind, tags, content }: Rumor): Rumor => ({
  id,
  pubkey,
  created_at,
  kind: kind === CONCORD_EDIT_KIND ? (edit({ id }, content).kind ?? kind) : kind,
  tags,
  content,
});
