/** Forwarding messages to another chat, and saving their files */

import { ok, type Result } from '@stufftr/core/helpers/result';
import { copyText as copyToClipboard } from '@stufftr/ui';
import type { Chat } from '../chat';
import { textMessage, typedContent, typedMessage } from '../messages';
import type { ChatMessage } from '../types';
import { loadFile, sendFile } from './sendFile';

/**
 * Sends a message's text, data and files to another chat, as the user's own message: nothing says
 * who wrote it. Files are uploaded again, as each chat encrypts them for its people.
 */
export async function forwardMessage(
  chat: Chat,
  message: ChatMessage,
  to: string,
  /** Its text as shown, e.g. edited */
  text = message.content
): Promise<Result<unknown>> {
  const typed = typedContent(message);
  if (typed) {
    const { type, data, manifest } = typed;
    return chat.send(to, typedMessage({ type, data, ...(manifest ? { manifest } : {}) }, text));
  }
  const files = chat.attachments(message);
  for (const attachment of files) {
    const file = await loadFile(chat, message, attachment);
    if (!file.success) return file;
    const { name = 'file', type } = attachment;
    const sent = await sendFile(chat, to, new File([file.data], name, { type }));
    if (!sent.success) return sent;
  }
  // A file's address isn't text
  return text && !files.some((f) => f.url === text)
    ? chat.send(to, textMessage(text))
    : ok(undefined);
}

/** A message to forward, with its text as shown */
export interface ForwardItem {
  message: ChatMessage;
  text?: string;
}

/**
 * Forwards messages to `to` in order, all but those already there (`sent`: their ids, e.g. from a
 * try that stopped). Stops at the first that fails; `sent` then says which went, for trying again
 */
export async function forwardMessages(
  chat: Chat,
  items: readonly ForwardItem[],
  to: string,
  sent: ReadonlySet<string> = new Set(),
  forward: typeof forwardMessage = forwardMessage
): Promise<{ sent: ReadonlySet<string>; result: Result<unknown> }> {
  const done = new Set(sent);
  for (const { message, text } of items) {
    if (done.has(message.id)) continue;
    const result = await forward(chat, message, to, text);
    if (!result.success) return { sent: done, result };
    done.add(message.id);
  }
  return { sent: done, result: ok(undefined) };
}

/** Saves a message's files on the device */
export async function saveFiles(chat: Chat, message: ChatMessage): Promise<Result<unknown>> {
  for (const attachment of chat.attachments(message)) {
    const file = await loadFile(chat, message, attachment);
    if (!file.success) return file;
    const url = URL.createObjectURL(file.data);
    const name = attachment.name ?? new URL(attachment.url).pathname.split('/').at(-1) ?? 'file';
    Object.assign(document.createElement('a'), { href: url, download: name }).click();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }
  return ok(undefined);
}

/** Copies text to the browser clipboard (`copyText` of `@stufftr/ui`); empty text: nothing */
export const copyText = async (text: string): Promise<void> => {
  if (text) await copyToClipboard(text);
};
