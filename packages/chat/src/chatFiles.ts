/** The files of a conversation, and which of them load by themselves */

import type { Chat } from './chat';
import { timeline } from './timeline';
import type { Attachment, ChatMessage } from './types';

export interface SentFile {
  message: ChatMessage;
  file: Attachment;
}

/** Drawn as a photo; an SVG may hold scripts, so it is a file */
export const isPhoto = ({ type }: Attachment): boolean =>
  type.startsWith('image/') && type !== 'image/svg+xml';

/**
 * Whether files load without a click: where the user writes too, or all is public. Elsewhere the
 * server they're on would see that a stranger's file was read
 */
export function loadsFiles(chat: Chat, conversation: string): boolean {
  const transport = chat.conversation(conversation)?.transport;
  return (
    chat.transports.find((t) => t.id === transport)?.level === 'public' ||
    timeline(chat.messages(conversation), chat.pubkey, { all: true }).some(
      (entry) => entry.message.pubkey === chat.pubkey
    )
  );
}

/** All files of a conversation's messages, threads included, the oldest first */
export const filesOf = (chat: Chat, conversation: string): SentFile[] =>
  timeline(chat.messages(conversation), chat.pubkey, { all: true })
    .filter((entry) => !entry.deleted)
    .flatMap(({ message }) => chat.attachments(message).map((file) => ({ message, file })));
