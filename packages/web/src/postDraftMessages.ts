/** User-facing text of <str-post-draft>, with English defaults */
export interface PostDraftMessages {
  draft: string;
  /** Beside it, when the draft could be published */
  onlyYou: string;
  /** When it can't yet: what is missing */
  unfinished: (problems: readonly string[]) => string;
  untitled: string;
  menu: string;
  edit: string;
  close: string;
  publishToEveryone: string;
  publishTo: (space: string) => string;
  delete: string;
  deleteHeading: string;
  deleteMessage: string;
  cancel: string;
}

export const DEFAULT_POST_DRAFT_MESSAGES: PostDraftMessages = {
  draft: 'Draft',
  onlyYou: 'Only you see this',
  unfinished: (problems) => `Not finished: ${problems.join(', ')}`,
  untitled: 'Untitled',
  menu: 'More about this draft',
  edit: 'Edit',
  close: 'Close',
  publishToEveryone: 'Publish to everyone',
  publishTo: (space) => `Publish to ${space}`,
  delete: 'Delete draft',
  deleteHeading: 'Delete this draft?',
  deleteMessage: "It is only kept on your devices and can't be brought back.",
  cancel: 'Cancel',
};
