/** User-facing text of <str-saved-post>, with English defaults */

export interface SavedPostMessages {
  /** What saving does, before and after it */
  hint: string;
  saved: string;
  save: string;
  remove: string;
  failed: (problem: string) => string;
}

export const DEFAULT_SAVED_POST_MESSAGES: SavedPostMessages = {
  hint: 'Keeps a copy only you can see, on your devices once sync is on. Nobody is told.',
  saved: 'You have saved this. Removing it takes away your copy; the post itself stays.',
  save: 'Save',
  remove: 'Remove',
  failed: (problem) => `It didn’t work: ${problem}`,
};
