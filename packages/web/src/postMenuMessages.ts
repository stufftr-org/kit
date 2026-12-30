/**
 * User-facing text of <str-post-menu> (a post's "⋯" menu and raw-data panel), with English
 * defaults. Apps override any of it through the menu's `messages` property, or the view's and
 * feed's `menuMessages` (e.g. translations).
 */
export interface PostMenuMessages {
  /** The menu button's accessible name */
  menu: string;
  /** A composer's Form / JSON switch (#560) */
  asForm: string;
  asJson: string;
  /** A composer's events to publish, unsigned (#560) */
  unsignedEvent: string;
  unsignedHint: string;
  copyNpub: string;
  /** Copy the post's naddr or nevent; `prefix` is which */
  copyPointer: (prefix: string) => string;
  copyJson: string;
  /** A manifest's own: its JSON, not the event's around it (#944) */
  copyManifest: string;
  edit: string;
  /** Edit, for somebody else's post: what is changed goes out as a suggestion */
  suggest: string;
  rawData: string;
  /** Shown when the post is in the test-mode log: opens <str-dry-run-publish> */
  publishForReal: string;
  copied: string;
  /** The clipboard refused (e.g. an insecure page) */
  copyFailed: string;
  close: string;
  author: string;
  kind: string;
  dTag: string;
  pointer: string;
  relays: string;
  /** No relay is known (e.g. a post being previewed, or from a test-mode log) */
  noRelays: string;
  tags: string;
  json: string;
  signature: string;
  /** Delete for the reader's own post, and its confirmation (Q40.4 on #560) */
  deletePost: string;
  deleteHeading: string;
  deleteMessage: string;
  /** A composer's open draft, removed from the outbox */
  deleteDraft: string;
  deleteDraftHeading: string;
  deleteDraftMessage: string;
  /** The confirmation's button */
  deleteConfirm: string;
  cancel: string;
  /** Shown in place of a post deleted here */
  deleted: string;
  /** The deletion couldn't be sent */
  deleteFailed: (problem: string) => string;
}

export const DEFAULT_POST_MENU_MESSAGES: PostMenuMessages = {
  menu: 'More',
  asForm: 'Form',
  asJson: 'JSON',
  unsignedEvent: 'Event to publish',
  unsignedHint: 'What Publish would send now, before signing: no id or signature yet.',
  copyNpub: "Copy author's npub",
  copyPointer: (prefix) => `Copy ${prefix}`,
  copyJson: 'Copy event JSON',
  copyManifest: 'Copy JSON',
  edit: 'Edit',
  suggest: 'Suggest changes',
  rawData: 'Raw data',
  publishForReal: 'Publish for real…',
  copied: 'Copied',
  copyFailed: "Couldn't copy",
  close: 'Close',
  author: 'Author',
  kind: 'Kind',
  dTag: 'd tag',
  pointer: 'Link',
  relays: 'Found on',
  noRelays: 'Not fetched from a relay in this session',
  tags: 'Tags',
  json: 'JSON',
  signature: 'Signature',
  deletePost: 'Delete…',
  deleteHeading: 'Delete this post?',
  deleteMessage:
    'Asks the relays (or the private space) that have it to delete it. Apps that copied it may still show it.',
  deleteDraft: 'Delete draft…',
  deleteDraftHeading: 'Delete this draft?',
  deleteDraftMessage: 'It is removed from this device’s outbox.',
  deleteConfirm: 'Delete',
  cancel: 'Cancel',
  deleted: 'You deleted this post.',
  deleteFailed: (problem) => `It couldn’t be deleted: ${problem}`,
};
