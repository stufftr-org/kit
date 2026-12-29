/** User-facing text of the drafts in <str-post-outbox> (`outboxPreview`), with English defaults */
export interface OutboxPreviewMessages {
  post: string;
  /** What a package keeps for itself, e.g. a chat's message */
  message: string;
  manifest: (id: string) => string;
  /** The draft's post type can't be loaded now */
  notLoaded: string;
}

export const DEFAULT_OUTBOX_PREVIEW_MESSAGES: OutboxPreviewMessages = {
  post: 'Post',
  message: 'Message not sent yet',
  manifest: (id) => `Manifest “${id}”`,
  notLoaded: 'Its post type can’t be loaded now, so it can’t be shown.',
};
