/** User-facing text of <str-post-preview>, with English defaults (override: `messages`) */
export interface PostPreviewMessages {
  /** On its picture: how many more there are */
  more: (count: number) => string;
  date: (date: Date) => string;
  /** The button of a post with nothing to say in a small box */
  untitled: string;
}

export const DEFAULT_POST_PREVIEW_MESSAGES: PostPreviewMessages = {
  more: (count) => `+${count}`,
  date: (date) => date.toLocaleDateString(undefined, { dateStyle: 'medium' }),
  untitled: 'Open the post',
};
