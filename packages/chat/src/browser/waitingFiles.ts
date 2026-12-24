/**
 * Files to send later: without a connection, or on mobile data when the user chose "Upload
 * later" (as for posts). They wait on this device, unencrypted, and are encrypted when sent.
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

const waitingOf = async (pubkey: string): Promise<WaitingFile[]> => {
  const all = (await request((await store('readonly')).getAll())) as WaitingFile[];
  return all.filter((waiting) => waiting.pubkey === pubkey);
};

export async function removeWaitingFiles(pubkey: string): Promise<void> {
  for (const { id } of await waitingOf(pubkey)) {
    if (id !== undefined) await request((await store('readwrite')).delete(id));
  }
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
  const { id, conversation, file, thread } = waiting;
  const root = chat.messages(conversation).find((m) => m.id === thread);
  // Not into the channel instead, where others would see it without what it answers
  if (thread && !root) return;
  const sent = await sendFile(root ? inThread(chat, root) : chat, conversation, file);
  if (!sent.success || id === undefined) return;
  await request((await store('readwrite')).delete(id));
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
export async function resendFailed(chat: Chat): Promise<void> {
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
