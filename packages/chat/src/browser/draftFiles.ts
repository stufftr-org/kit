/**
 * A chat draft's photos and files. The draft names them (`draftFiles`, beside its text in the chat
 * settings), so the list syncs with the text; the files wait in this browser, where sent-later
 * files do (`waitingFiles`), and are encrypted when sent. On the user's other device the draft
 * shows that a file is missing there, as a post's draft does.
 */

import type { MediaPluginConfig } from '@stufftr/plugin-media';
import { deferFile, deferredFile, keepFiles, releaseDeferred } from '@stufftr/plugin-media/browser';
import type { Chat } from '../chat';
import type { ChatSettings, DraftFile } from '../settings';
import { keepDraftFile, keptDraftFile, removeDraftFile } from './waitingFiles';

/** One of the draft's files as shown: `url` is its local URL, missing when it isn't on this device */
export interface ShownDraftFile extends DraftFile {
  url?: string;
}

/** The open chat's draft, or its thread's */
const draftFilesIn = (settings: ChatSettings, thread?: string): readonly DraftFile[] =>
  (thread ? settings.threads?.[thread]?.draftFiles : settings.draftFiles) ?? [];

/** Module state: the local URL of each kept file, so it is read once per page */
const urls = new Map<string, string>();
const urlKey = (chat: Chat, key: string): string => `${chat.pubkey} ${key}`;

/** Changes of a draft's list, one after another: each starts from the one before */
let changing: Promise<unknown> = Promise.resolve();
const inTurn = <T>(change: () => Promise<T>): Promise<T> => {
  const done = changing.then(change);
  changing = done.catch(() => undefined);
  return done;
};

const save = (chat: Chat, id: string, thread: string | undefined, draftFiles: DraftFile[]) =>
  chat.configure(id, thread ? { threads: { [thread]: { draftFiles } } } : { draftFiles });

/** Loads the draft's files from this browser */
export const loadDraftFiles = (
  chat: Chat,
  files: readonly DraftFile[]
): Promise<ShownDraftFile[]> =>
  Promise.all(
    files.map(async (file) => {
      const known = urls.get(urlKey(chat, file.key));
      if (known) return { ...file, url: known };
      const kept = await keptDraftFile(chat.pubkey, file.key).catch(() => undefined);
      if (!kept) return file;
      const url = deferFile(kept);
      urls.set(urlKey(chat, file.key), url);
      return { ...file, url };
    })
  );

export interface DraftFilesOptions {
  /** The thread (its first message's id) whose draft it is */
  thread?: string;
  /** Size and quality, as the media field takes them */
  config?: MediaPluginConfig;
  /** How many files a message takes */
  max?: number;
}

/**
 * Adds files to a chat's draft, shrunk to the user's quality; returns the names of those too large.
 * Nothing is sent by it
 */
export const addDraftFiles = (
  chat: Chat,
  id: string,
  files: readonly File[],
  { thread, config, max }: DraftFilesOptions = {}
): Promise<string[]> =>
  inTurn(async () => {
    const before = draftFilesIn(await chat.settings(id), thread);
    const kept = await keepFiles(files, config, before.length, max);
    const added: DraftFile[] = [];
    for (const url of kept.urls) {
      const file = deferredFile(url);
      if (!file) continue;
      const key = crypto.randomUUID();
      await keepDraftFile({ pubkey: chat.pubkey, conversation: id, thread, file, draft: key });
      urls.set(urlKey(chat, key), url);
      added.push({ key, name: file.name, type: file.type });
    }
    await save(chat, id, thread, [...before, ...added]);
    return kept.tooLarge;
  });

/** Takes files out of a chat's draft and out of this browser: removed, or sent */
export const removeDraftFiles = (
  chat: Chat,
  id: string,
  keys: readonly string[],
  thread?: string
): Promise<void> =>
  inTurn(async () => {
    const before = draftFilesIn(await chat.settings(id), thread);
    await save(
      chat,
      id,
      thread,
      before.filter((file) => !keys.includes(file.key))
    );
    for (const key of keys) {
      const url = urls.get(urlKey(chat, key));
      if (url) releaseDeferred(url);
      urls.delete(urlKey(chat, key));
      await removeDraftFile(chat.pubkey, key);
    }
  });

/** What an app's own chat view needs to show the open draft's files (`<str-chat>` is one) */
export interface DraftFilesHost {
  _chat?: Chat;
  _open?: { id: string };
  _threadRoot?: { id: string };
  _settings: ChatSettings;
  _files: readonly ShownDraftFile[];
}

/** Shows the files of the draft that is open now, as the settings name them */
export async function showDraftFiles(host: DraftFilesHost): Promise<void> {
  const { _chat: chat, _open: open, _threadRoot: root } = host;
  const named = draftFilesIn(host._settings, root?.id);
  const same =
    named.length === host._files.length && named.every((f, i) => f.key === host._files[i]?.key);
  if (!chat || !open || (same && host._files.every((file) => file.url))) return;
  const files = await loadDraftFiles(chat, named);
  // Another chat or thread was opened meanwhile: it shows its own
  if (host._open?.id === open.id && host._threadRoot?.id === root?.id) host._files = files;
}
