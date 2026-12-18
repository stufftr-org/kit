/**
 * User-facing text of <str-post-form>, with English defaults. Apps override any of it through its
 * `messages` property (e.g. translations).
 */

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
}

export const DEFAULT_POST_MESSAGES: PostMessages = {
  publish: 'Publish',
  saveChanges: 'Save changes',
  publishing: 'Publishing…',
  published: 'Published.',
  loading: 'Loading…',
  typeNotLoaded: 'This post type couldn’t be loaded.',
};
