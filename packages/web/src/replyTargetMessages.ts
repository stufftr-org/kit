/**
 * User-facing text of the reply context panel (`show-reply-target`, `editable-reply-target`) of
 * `StrPost` and <str-post-composer>, with English defaults. Apps override any of it (e.g.
 * translations) through the element's `messages`.
 */

export interface ReplyTargetMessages {
  title: string;
  /** With `editable-reply-target` */
  titleEditable: string;
  replyToEventId: string;
  replyToEventIdHint: string;
  replyToPubkey: string;
  replyToPubkeyHint: string;
  rootEventId: string;
  rootEventIdHint: string;
  rootPubkey: string;
  rootPubkeyHint: string;
}

export const DEFAULT_REPLY_TARGET_MESSAGES: ReplyTargetMessages = {
  title: 'Reply Context',
  titleEditable: 'Reply Context (editable)',
  replyToEventId: 'Reply to event id',
  replyToEventIdHint: 'Parent event id',
  replyToPubkey: 'Reply to pubkey',
  replyToPubkeyHint: 'Parent author pubkey',
  rootEventId: 'Root event id',
  rootEventIdHint: 'Thread root event id',
  rootPubkey: 'Root pubkey',
  rootPubkeyHint: 'Thread root pubkey',
};
