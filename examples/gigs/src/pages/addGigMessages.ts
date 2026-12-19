/** User-facing text of the Add a gig flow, with English defaults ready for translation */

export interface AddGigMessages {
  poster: string;
  useAsPicture: string;
  remove: string;
  ask: (provider: string) => string;
  asking: (provider: string) => string;
  askDone: string;
  missingApiKey: string;
  checkingLinks: string;
  readingAnswer: string;
  readFailed: (reason: string) => string;
  preview: string;
  reading: string;
  copyPrompt: string;
  promptCopied: string;
  /** The clipboard refused: the prompt is selected for copying by hand */
  promptCopyFailed: string;
}

export const DEFAULT_ADD_GIG_MESSAGES: AddGigMessages = {
  poster: 'Poster',
  useAsPicture: "Use as the event's picture",
  remove: 'Remove',
  ask: (provider) => `Ask ${provider}`,
  asking: (provider) => `Asking ${provider}…`,
  askDone: 'Done: check the preview below.',
  missingApiKey: 'Enter your API key, or use the prompt with any AI.',
  checkingLinks: 'Checking the links…',
  readingAnswer: 'Reading the answer: finding the venue and the artists’ pages…',
  readFailed: (reason) => `Couldn't read the answer: ${reason}`,
  preview: 'Preview',
  reading: 'Reading…',
  copyPrompt: 'Copy prompt',
  promptCopied: 'Copied: paste it into any AI.',
  promptCopyFailed: "Couldn't copy: it's selected, copy it with Ctrl+C or ⌘C.",
};
