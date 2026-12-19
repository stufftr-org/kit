/**
 * User-facing text of <str-post-form>, with English defaults. Apps override any of it through its
 * `messages` property (e.g. translations).
 */

import type { EventStandardsIssue } from '@stufftr/manifest/standardsCheck';
// The composer's outbox text, until <str-post-composer> is removed and it moves here (#698)
import { DEFAULT_COMPOSER_MESSAGES } from '../composerMessages';
import { DEFAULT_REPLY_TARGET_MESSAGES, type ReplyTargetMessages } from '../replyTargetMessages';

export interface PostMessages {
  publish: string;
  /** The button in edit mode */
  saveChanges: string;
  publishing: string;
  published: string;
  /** A post type (`postType`) is loading */
  loading: string;
  /** A post type couldn't be loaded, or can't be shown */
  typeNotLoaded: string;
  /** A post shown by its address couldn't be found, or its post type couldn't be loaded */
  postNotLoaded: string;
  /** What the post would publish that the NIPs don't define (a warning: it still publishes) */
  notStandard: (issue: EventStandardsIssue) => string;
  /** Its files upload later: the post waits in the outbox */
  queued: string;
  /** "Publish at" (`schedule`), and once a timed post is queued */
  sendAt: string;
  sendAtHint: string;
  scheduled: (date: Date) => string;
  /** The button with `drafts`, and once it saved */
  saveDraft: string;
  draftSaved: string;
  signInToSave: string;
  /** The publish format picker's label */
  publishAs: string;
  /** The reply context panel (`show-reply-target`) */
  replyTarget: ReplyTargetMessages;
}

const what: Record<EventStandardsIssue['code'], (at: string) => string> = {
  'standard-content': () => 'formatted text (Markdown) where plain text is expected',
  'standard-tag': (at) => `the tag “${at}”, which this kind doesn’t define`,
  'standard-tag-value': (at) => `several lines in the tag “${at}”`,
  'standard-id': (at) => `the identifier “${at}”, of a type NIP-73 doesn’t list`,
};

export const DEFAULT_POST_MESSAGES: PostMessages = {
  publish: 'Publish',
  saveChanges: 'Save changes',
  publishing: 'Publishing…',
  published: 'Published.',
  loading: 'Loading…',
  typeNotLoaded: 'This post type couldn’t be loaded.',
  postNotLoaded: 'This post couldn’t be loaded.',
  notStandard: (issue) => `Not standard Nostr (${issue.nip}): ${what[issue.code](issue.at)}`,
  queued: DEFAULT_COMPOSER_MESSAGES.queued,
  sendAt: DEFAULT_COMPOSER_MESSAGES.sendAt,
  sendAtHint: DEFAULT_COMPOSER_MESSAGES.sendAtHint,
  scheduled: DEFAULT_COMPOSER_MESSAGES.scheduled,
  saveDraft: DEFAULT_COMPOSER_MESSAGES.saveDraft,
  draftSaved: DEFAULT_COMPOSER_MESSAGES.draftSaved,
  signInToSave: DEFAULT_COMPOSER_MESSAGES.signInToPublish,
  publishAs: 'Publish as',
  replyTarget: DEFAULT_REPLY_TARGET_MESSAGES,
};
