/** Concord's events as the chat's messages: only edits have another kind (CORD-02, Appendix B) */

import { edit, type Rumor, THREAD_KIND } from '@stufftr/chat';
import { DELETION_KIND } from '@stufftr/core/nostr/event';
import { withoutAddresses } from './files';

export const CONCORD_TEXT_KIND = 9;
const REACTION_KIND = 7;
/** A message's new text, by its author */
export const CONCORD_EDIT_KIND = 3302;

const CHAT_EDIT_KIND = edit({ id: '' }, '').kind;

/** What is read of a channel */
export const READ_KINDS = [
  CONCORD_TEXT_KIND,
  THREAD_KIND,
  REACTION_KIND,
  DELETION_KIND,
  CONCORD_EDIT_KIND,
];

/** The event as the chat knows it; its id stays, as others refer to it */
export const fromConcord = ({ id, pubkey, created_at, kind, tags, content }: Rumor): Rumor => ({
  id,
  pubkey,
  created_at,
  kind: kind === CONCORD_EDIT_KIND ? (CHAT_EDIT_KIND ?? kind) : kind,
  tags,
  content: withoutAddresses(content, { tags }),
});

/** The chat's message for the client, which adds the channel and sets the time, so its id changes */
export const toConcord = ({ created_at, kind, tags, content }: Rumor) => ({
  created_at,
  kind: kind === CHAT_EDIT_KIND ? CONCORD_EDIT_KIND : kind,
  tags,
  content,
});
