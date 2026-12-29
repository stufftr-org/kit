/**
 * Photos and files of a chat's draft, kept as a post's are (`keepFiles`, `draftForComposer`): they
 * wait in the outbox until the message is sent, which encrypts them.
 */

import { deferredUpload } from '@stufftr/local';
import type { MediaPluginConfig } from '@stufftr/plugin-media';
import { keepFiles } from '@stufftr/plugin-media/browser';
import { openDraft } from '@stufftr/posts/browser';
import type { Chat } from '../chat';
import type { ChatSettings, DraftFile } from '../settings';

/** The open chat's draft files, or its thread's */
export const draftFilesIn = (settings: ChatSettings, thread?: string): readonly DraftFile[] =>
  (thread ? settings.threads?.[thread]?.draftFiles : settings.draftFiles) ?? [];

/** Changes the list of files of a chat's draft, or of a thread's */
export const setDraftFiles = (
  chat: Chat,
  id: string,
  draftFiles: DraftFile[],
  thread?: string
): Promise<void> =>
  chat.configure(id, thread ? { threads: { [thread]: { draftFiles } } } : { draftFiles });

/** Adds files to a chat's draft, nothing is sent by it; the names of those too large */
export async function addDraftFiles(
  chat: Chat,
  id: string,
  files: readonly File[],
  { thread, config, max }: { thread?: string; config?: MediaPluginConfig; max?: number } = {}
): Promise<string[]> {
  const before = draftFilesIn(await chat.settings(id), thread);
  const { kept, tooLarge } = await keepFiles(files, config, before.length, max);
  const known = new Set(before.map(({ url }) => url));
  const added = kept.flatMap(({ url }) => {
    const upload = known.has(url) ? undefined : deferredUpload(url)?.upload;
    return upload ? [{ url, name: upload.name ?? '', type: upload.type }] : [];
  });
  await setDraftFiles(chat, id, [...before, ...added], thread);
  return tooLarge;
}

/** Whether a draft's file is on this device: another one's can't be sent from here */
export const isHere = ({ url }: DraftFile): boolean => !!deferredUpload(url);

/** Loads the draft's files that are on this device, so they can be shown and sent */
export async function loadDraftFiles(chat: Chat, id: string, thread?: string): Promise<void> {
  const files = draftFilesIn(await chat.settings(id), thread);
  if (files.every(isHere)) return;
  const item = await chat.draftItem(id, thread);
  if (item) await openDraft(item);
}

/** The draft's files, to send them */
export const filesToSend = (files: readonly DraftFile[]): File[] =>
  files.flatMap(({ url, name, type }) => {
    const file = deferredUpload(url)?.file;
    return file ? [new File([file], name, { type })] : [];
  });
