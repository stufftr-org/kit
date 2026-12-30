/** User-facing text of <str-post-backup>, with English defaults apps can override */

export interface BackupMessages {
  heading: string;
  /** What the file is, and who can open it */
  about: string;
  /** Before the list of what is in it */
  contains: string;
  /** Names of its parts by id, e.g. `{ chats: 'Chats' }`; default each part's own */
  parts: Record<string, string>;
  /** What isn't in it */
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
  without:
    'Not in the file: passwords and keys, and photos and files that are on servers. Those are links, and may be gone later.',
  save: 'Save a backup file',
  saved: 'The file is saved. Keep it where you find it again.',
  load: 'Load a backup file',
  loadHint: 'Only one you saved yourself. What is here stays, and nothing is sent.',
  signIn: 'Sign in to save or load a backup file.',
  added: (part, count) => `${part}: ${count} added`,
  nothingNew: 'Everything in the file is here already.',
  failed: (part, reason) => `${part}: not loaded. ${reason}`,
};
