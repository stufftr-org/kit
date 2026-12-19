/**
 * User-facing text of <str-post-form>, with English defaults. Apps override any of it through its
 * `messages` property (e.g. translations).
 */

import type { EventStandardsIssue } from '@stufftr/manifest/standardsCheck';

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
};
