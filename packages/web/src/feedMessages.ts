/**
 * User-facing text of <str-post-feed>, with English defaults. Apps override any of it
 * through the feed's `messages` property (e.g. translations).
 */
export interface FeedMessages {
  loading: string;
  empty: string;
  /** The reply box's send button */
  sendComment: string;
  /** The button that shows only the reader's drafts */
  myDrafts: (count: number) => string;
  /** The button while the signer wasn't asked yet who is reading */
  showMyDrafts: string;
}

export const DEFAULT_FEED_MESSAGES: FeedMessages = {
  loading: 'Loading...',
  empty: 'No posts yet',
  sendComment: 'Comment',
  myDrafts: (count) => `My drafts (${count})`,
  showMyDrafts: 'Show my drafts',
};
