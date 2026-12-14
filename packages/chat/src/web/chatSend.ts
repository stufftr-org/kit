/**
 * What <str-chat> sends from its input: the text (a reply, an edit, mentions) with the files
 * waiting with it, and the form it gets from `input` (inline JSON or a manifest's address).
 */

import { fetchManifestByATag } from '@stufftr/manifest/lookup';
import { sendWithFiles } from '../browser/sendFile';
import { sendFileLater, shouldWait } from '../browser/waitingFiles';
import { type ChatForm, chatFormOf, parseChatForm } from '../chatForm';
import { edit, textMessage } from '../messages';
import { toPubkey } from '../openConversation';
import type { MessageDraft } from '../types';
import type { NostrChat } from './chatElement';

const draftOf = (chat: NostrChat, text: string): MessageDraft => {
  const { _editing: editing, _replyTo: to } = chat;
  if (editing) return edit(editing.message, text);
  const mentions = (text.match(/n(?:pub|profile)1[02-9ac-hj-np-z]+/g) ?? []).flatMap(
    (person) => toPubkey(person) ?? []
  );
  return textMessage(text, { ...(to ? { replyTo: to.message } : {}), mentions });
};

export async function sendFromInput(
  element: NostrChat,
  text: string,
  files: readonly File[] = []
): Promise<void> {
  const draft = text ? draftOf(element, text) : undefined;
  element._cancel();
  element._setDraft('', true);
  if (files.length === 0) {
    if (draft) await element._send(draft);
    return;
  }
  const id = element._open?.id;
  const chat = await element._writer();
  if (!chat || !id) return;
  if (shouldWait()) {
    // Offline or waiting for wifi: the files go later, each on its own, the text now
    for (const file of files) await sendFileLater(chat, id, file);
    if (draft) await element._send(draft);
    return;
  }
  element._uploading = true;
  element._report(await sendWithFiles(chat, id, files, draft));
  element._uploading = false;
}

/** The input's form: `input` as JSON or a manifest's `30078:` address, else from the plugins */
export async function loadForm(
  input: string | ChatForm | undefined,
  plugins: readonly string[]
): Promise<ChatForm> {
  if (!input) return chatFormOf(plugins);
  if (typeof input !== 'string') return input;
  if (input.trim().startsWith('{')) return parseChatForm(input) ?? chatFormOf(plugins);
  const manifest = (await fetchManifestByATag(input).catch(() => undefined))?.manifest;
  return manifest ?? chatFormOf(plugins);
}
