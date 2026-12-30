/** User-facing text of <str-post-backup>, with English defaults apps can override */

export interface BackupMessages {
  heading: string;
  /** What the file is, and who can open it */
  about: string;
  /** Before the list of what is in it */
  contains: string;
  /** Names of its parts by id, e.g. `{ chats: 'Chats' }`; default each part's own */
  parts: Record<string, string>;
  /** Passwords and keys are in it too */
  secrets: string;
  /** What isn't in it, and why */
  without: string;
  save: string;
  saved: string;
  load: string;
  loadHint: string;
  signIn: string;
  /** Loaded: how many of a part were new here */
  added: (part: string, count: number) => string;
  nothingNew: string;
  /** A part that couldn't be loaded */
  failed: (part: string, reason: string) => string;
}

export const DEFAULT_BACKUP_MESSAGES: BackupMessages = {
  heading: 'Backup file',
  about:
    'Save what this browser keeps for you in one file. It is encrypted: only your own signer can open it. Without your account it can’t be read, by you either.',
  contains: 'In the file:',
  parts: {},
  secrets:
    'With the settings go passwords and keys you entered here, e.g. for an AI or a map: as private as the rest of the file.',
  without:
    'Not in the file: your account’s own secret key, which your signer keeps; public chats and communities, which come back from their relays; disappearing messages, which the file would keep; photos and files that are on servers, only their links, so they may be gone later.',
  save: 'Save a backup file',
  saved: 'The file is saved. Keep it where you find it again.',
  load: 'Load a backup file',
  loadHint: 'Only one you saved yourself. What is here stays, and nothing is sent.',
  signIn: 'Sign in to save or load a backup file.',
  added: (part, count) => `${part}: ${count} added`,
  nothingNew: 'Everything in the file is here already.',
  failed: (part, reason) => `${part}: not loaded. ${reason}`,
};
