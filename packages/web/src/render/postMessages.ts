/**
 * User-facing text of <str-post>, with English defaults. Apps override any of it through its
 * `messages` property (e.g. translations).
 */

import type { WaitingPosts } from '@stufftr/local/browser';
import type { EventStandardsIssue } from '@stufftr/manifest/standardsCheck';
import { DEFAULT_REPLY_TARGET_MESSAGES, type ReplyTargetMessages } from '../replyTargetMessages';
import { DEFAULT_LINK_RELAYS_MESSAGES, type LinkRelaysMessages } from './linkRelaysMessages';
import {
  DEFAULT_UNENCRYPTED_FILES_MESSAGES,
  type UnencryptedFilesMessages,
} from './unencryptedFilesMessages';
import { DEFAULT_WAITING_NOTE } from './waitingNoteMessages';

export interface PostMessages extends LinkRelaysMessages {
  publish: string;
  /** The button in edit mode */
  saveChanges: string;
  publishing: string;
  published: string;
  /** A post type (`postType`) is loading */
  loading: string;
  /** A post type couldn't be loaded, or can't be shown */
  typeNotLoaded: string;
  /** A manifest the post type extends wasn't found, so it can't be filled in (#748) */
  parentNotFound: (ref: string) => string;
  /** The button that loads the post type again */
  retry: string;
  /** A post shown by its address couldn't be found, or its post type couldn't be loaded */
  postNotLoaded: string;
  /** The post type a post names wasn't found: it is drawn as a plain post of its kind (#691) */
  typeNotFound: (ref: string) => string;
  /** What the post would publish that the NIPs don't define (a warning: it still publishes) */
  notStandard: (issue: EventStandardsIssue) => string;
  /** The Form / JSON switch (#560): above the text, and when it isn't JSON of an object */
  jsonHint: string;
  /** Loads the JSON from a file, by its button or dropped on it */
  jsonLoad: string;
  jsonDrop: string;
  notJson: (problem: string) => string;
  /** JSON the post type can't take (the manifest form's without a body list); the form keeps its values */
  jsonRefused: (problem: string) => string;
  /** Keys that are none of the post type's fields: applied without them (#670) */
  jsonUnknownKeys: (keys: readonly string[]) => string;
  /** A pasted event of a kind the post type doesn't publish */
  jsonOtherKind: (kind: number) => string;
  /** The JSON has none of the post type's fields */
  jsonNoFields: (keys: readonly string[]) => string;
  /** Saving or publishing while the JSON opens as another post type */
  jsonOpening: string;
  /** The JSON's own form couldn't be loaded */
  jsonNotOpened: (problem: string) => string;
  /** Publishing while fields say what doesn't block (#560): asked first */
  warningsHeading: string;
  warningsMessage: (warnings: readonly string[]) => string;
  publishAnyway: string;
  /** Its files upload later: the post waits in the outbox */
  queued: string;
  /** "Publish at" (`schedule`), and once a timed post is queued */
  sendAt: string;
  sendAtHint: string;
  /** The button beside the time that removes it: published now again */
  clearSendAt: string;
  /** The send button while a time is set, instead of "Publish" */
  schedule: string;
  scheduled: (date: Date) => string;
  /** The button with `drafts`, and once it saved */
  saveDraft: string;
  /** The send button's options (#721): now, at a time, and where: everyone or a private space */
  publishNow: string;
  publishAt: string;
  /** ▾'s "On Wi-Fi only": files wait and upload on Wi-Fi (one setting with the photo field's) */
  onWifiOnly: string;
  /** Beside the send button: the posts that wait in the outbox, and why (#467) */
  waitingPosts: (posts: WaitingPosts) => string;
  everyone: string;
  publishTo: (space: string) => string;
  draftSaved: string;
  /** The button beside it: an empty form for the next post */
  writeAnother: string;
  signInToSave: string;
  /** The publish format picker's label */
  publishAs: string;
  /** A post in a private space with a time: the outbox only sends to relays */
  notLaterInSpace: string;
  /** While the files that waited for publishing upload */
  uploading: string;
  /** The warning about a private post's files anyone can open, and asking to delete one (#790) */
  unencryptedFiles: UnencryptedFilesMessages;
  /** The reply context (the `reply` part) */
  replyTarget: ReplyTargetMessages;
}

const what: Record<EventStandardsIssue['code'], (at: string) => string> = {
  'standard-content': () => 'formatted text (Markdown) where plain text is expected',
  'standard-tag': (at) => `the tag “${at}”, which this kind doesn’t define`,
  'standard-tag-value': (at) => `several lines in the tag “${at}”`,
  'standard-id': (at) => `the identifier “${at}”, of a type NIP-73 doesn’t list`,
};

export const DEFAULT_POST_MESSAGES: PostMessages = {
  ...DEFAULT_LINK_RELAYS_MESSAGES,
  publish: 'Publish',
  saveChanges: 'Save changes',
  publishing: 'Publishing…',
  published: 'Published.',
  loading: 'Loading…',
  typeNotLoaded: 'This post type couldn’t be loaded.',
  parentNotFound: (ref) =>
    `This post type builds on another one that couldn’t be found (${ref}), so part of its form is missing.`,
  retry: 'Try again',
  postNotLoaded: 'This post couldn’t be loaded.',
  typeNotFound: (ref) =>
    `This post was made with a post type that couldn’t be found (${ref}), so it’s shown as a plain post.`,
  jsonHint:
    "The post's values as JSON, by field. Changes here fill the form. A manifest, or a post made with another one, opens in its own form.",
  jsonLoad: 'Load a file',
  jsonDrop: 'or drop a .json file here',
  notJson: (problem) => `Not a JSON object: ${problem}`,
  jsonRefused: (problem) => `Not applied, the form is unchanged: ${problem}`,
  jsonUnknownKeys: (keys) =>
    `Not fields of this post type, left out: ${keys.join(', ')}. The other values fill the form.`,
  jsonOtherKind: (kind) =>
    `An event of kind ${kind}, which this post type doesn't publish: the form is unchanged.`,
  jsonNoFields: (keys) =>
    `none of its keys is a field of this post type (${keys.join(', ')}). A manifest has a "body" list with a "spec" in it.`,
  jsonOpening: 'Still opening the JSON, try again in a moment.',
  jsonNotOpened: (problem) =>
    `This couldn't be opened, so it isn't saved. Copy it, reload the page and try again. (${problem})`,
  warningsHeading: 'Publish with warnings?',
  warningsMessage: (warnings) => warnings.join(' '),
  publishAnyway: 'Publish anyway',
  notStandard: (issue) => `Not standard Nostr (${issue.nip}): ${what[issue.code](issue.at)}`,
  queued:
    'Saved to the outbox: the photos upload on wifi or when you choose, then the post is published',
  sendAt: 'Publish at',
  sendAtHint: 'Signed now, sent at that time while the app is open, else when it opens',
  clearSendAt: 'Remove the time: publish now',
  schedule: 'Schedule',
  scheduled: (date) => `Saved to the outbox: published at ${date.toLocaleString()}`,
  saveDraft: 'Save draft',
  publishNow: 'Publish now',
  publishAt: 'Publish at…',
  onWifiOnly: 'On Wi-Fi only',
  waitingPosts: DEFAULT_WAITING_NOTE,
  everyone: 'Everyone',
  publishTo: (space) => `Publish to ${space}`,
  draftSaved: 'Draft saved. Only you see it.',
  writeAnother: 'Write another',
  signInToSave: 'Sign in to publish: posts are signed with your Nostr key.',
  publishAs: 'Publish as',
  notLaterInSpace:
    "Posts in a private space can't be published at a set time yet. Remove the time to publish now.",
  uploading: 'Uploading files…',
  replyTarget: DEFAULT_REPLY_TARGET_MESSAGES,
  unencryptedFiles: DEFAULT_UNENCRYPTED_FILES_MESSAGES,
};
