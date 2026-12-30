/** User-facing text of <str-chat-leave>, with English defaults apps can override */

export interface LeaveMessages {
  heading: string;
  /** `name`: the account's */
  text: (name: string) => string;
  /** About messages that can be read once */
  once: string;
  canSave: string;
  failed: string;
  /** Saves a backup file; the question stays */
  file: string;
  fileSaved: string;
  save: string;
  keep: string;
  remove: string;
}

export const DEFAULT_LEAVE_MESSAGES: LeaveMessages = {
  heading: 'Signed out',
  text: (name) =>
    `The chats of ${name} are hidden, but still saved in this browser for the next sign-in. Remove them if others use it.`,
  once: "Marmot messages that aren't on another device of yours can't be read again once removed.",
  canSave:
    'Your sync can keep them, encrypted: they leave this browser and come back when you sign in.',
  failed: "Your chats couldn't be saved to your sync. They are still in this browser.",
  file: 'Save a backup file',
  fileSaved:
    'The file is saved. Only your signer can open it: load it under “Backup file” after you sign in again. Photos and files are links in it.',
  save: 'Move them to my sync',
  keep: 'Keep them here',
  remove: 'Remove them',
};
