/**
 * Files to send later: without a connection, or on mobile data when the user chose "Upload
 * later" (as for posts). They wait on this device, unencrypted, and are encrypted when sent.
 * A draft's files (`draftFiles.ts`) are kept here too, and aren't sent before the user sends it.
 */

import {
  connectionConditions,
  moveLegacyDatabase,
  prefersUploadLater,
} from '@stufftr/local/browser';
import type { Chat } from '../chat';
import { inThread } from '../threads';
import { sendFile } from './sendFile';

interface WaitingFile {
  id?: number;
  pubkey: string;
  conversation: string;
  /** The first message's id of the thread it goes into */
  thread?: string;
  file: File;
  /** It belongs to a draft: its key there */
  draft?: string;
}

const request = <T>(req: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });

const FILES = 'files';

/** Fired on `window` when a waiting file was added or sent */
export const WAITING_FILES_EVENT = 'stufftr:chat-files';

const store = async (mode: IDBTransactionMode): Promise<IDBObjectStore> => {
  await moveLegacyDatabase('stufftr-chat-files');
  const req = indexedDB.open('stufftr-chat-files', 1);
  req.onupgradeneeded = () => {
    req.result.createObjectStore(FILES, { keyPath: 'id', autoIncrement: true });
  };
  return (await request(req)).transaction(FILES, mode).objectStore(FILES);
};

/** Whether a file sent now should wait */
export const shouldWait = (): boolean =>
  !navigator.onLine || (prefersUploadLater() && connectionConditions().wifi === false);

const filesOf = async (pubkey: string): Promise<WaitingFile[]> => {
  const all = (await request((await store('readonly')).getAll())) as WaitingFile[];
  return all.filter((waiting) => waiting.pubkey === pubkey);
};

const waitingOf = async (pubkey: string): Promise<WaitingFile[]> =>
  (await filesOf(pubkey)).filter((file) => !file.draft);

const draftOf = async (pubkey: string, key: string): Promise<WaitingFile | undefined> =>
  (await filesOf(pubkey)).find((file) => file.draft === key);

const remove = async ({ id }: WaitingFile): Promise<void> => {
  if (id !== undefined) await request((await store('readwrite')).delete(id));
};

export const keepDraftFile = async (file: WaitingFile & { draft: string }): Promise<void> => {
  await request((await store('readwrite')).add(file));
};

export const keptDraftFile = async (pubkey: string, key: string): Promise<File | undefined> =>
  (await draftOf(pubkey, key))?.file;

export async function removeDraftFile(pubkey: string, key: string): Promise<void> {
  const file = await draftOf(pubkey, key);
  if (file) await remove(file);
}

/** Removes the account's files: those to send later, and those of drafts */
export async function removeWaitingFiles(pubkey: string): Promise<void> {
  for (const file of await filesOf(pubkey)) await remove(file);
}

export const waitingFiles = async (chat: Chat, conversation: string): Promise<number> =>
  (await waitingOf(chat.pubkey)).filter((w) => w.conversation === conversation).length;

export async function sendFileLater(
  chat: Chat,
  conversation: string,
  file: File,
  thread?: string
): Promise<void> {
  const waiting: WaitingFile = {
    pubkey: chat.pubkey,
    conversation,
    file,
    ...(thread ? { thread } : {}),
  };
  await request((await store('readwrite')).add(waiting));
  window.dispatchEvent(new Event(WAITING_FILES_EVENT));
}

/** Sends it, and forgets it once it is sent */
async function sendWaiting(chat: Chat, waiting: WaitingFile): Promise<void> {
  const { conversation, file, thread } = waiting;
  const root = chat.messages(conversation).find((m) => m.id === thread);
  // Not into the channel instead, where others would see it without what it answers
  if (thread && !root) return;
  const sent = await sendFile(root ? inThread(chat, root) : chat, conversation, file);
  if (!sent.success) return;
  await remove(waiting);
  window.dispatchEvent(new Event(WAITING_FILES_EVENT));
}

/** Sends what waits, one after another; `anyway`: also on mobile data */
export async function sendWaitingFiles(chat: Chat, anyway = false): Promise<void> {
  // Two tabs would send the same file twice
  const run = async (): Promise<void> => {
    for (const waiting of await waitingOf(chat.pubkey)) {
      if (!anyway && shouldWait()) return;
      await sendWaiting(chat, waiting);
    }
  };
  if (navigator.locks) await navigator.locks.request(`stufftr-chat-files:${chat.pubkey}`, run);
  else await run();
}

/** How old a message that wasn't sent may be to be sent again by itself (s) */
const RESEND_SECONDS = 24 * 60 * 60;

/** Sends the messages that failed, e.g. written without a connection, oldest first */
async function resendFailed(chat: Chat): Promise<void> {
  const since = Date.now() / 1000 - RESEND_SECONDS;
  for (const { conversation } of await chat.list()) {
    const failed = chat
      .messages(conversation.id)
      .filter((m) => m.state === 'failed' && m.pubkey === chat.pubkey && m.created_at > since)
      .sort((a, b) => a.created_at - b.created_at);
    for (const message of failed) await chat.retry(conversation.id, message);
  }
}

/** Sends what waits now, and whenever the device is online again (messages that failed, too) */
export function followConnection(chat: Chat): () => void {
  const send = () => void sendWaitingFiles(chat).catch(() => undefined);
  const online = () => void resendFailed(chat).then(send);
  window.addEventListener('online', online);
  send();
  return () => window.removeEventListener('online', online);
}
