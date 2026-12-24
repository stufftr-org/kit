/**
 * Notifications of new messages. While the app is open they come from the chat itself, for every
 * account (`notifyMessages`); what reaches a closed app needs a push service, which an app may
 * add as a driver. No driver and no server is built in.
 */

import type { Chat } from './chat';
import { isShownMessage } from './messages';
import { effectiveReadMark, isMessageRead } from './readMark';
import { now } from './rumor';
import { isMuted } from './settings';
import { timeline } from './timeline';
import type { ChatMessage, Conversation } from './types';

export interface ChatNotification {
  /** The account it's for */
  pubkey: string;
  conversation: Conversation;
  message: ChatMessage;
}

/** A way to notify while the app is closed, e.g. Web Push or Marmot's MIP-05 */
export interface PushDriver {
  id: string;
  /** Registers this device for the account's chats */
  enable: (chat: Chat) => Promise<void>;
  disable: (chat: Chat) => Promise<void>;
}

/** Older messages arrive while the chat loads: they aren't news */
const FRESH_SECONDS = 120;

const notificationFor = async (
  chat: Chat,
  message: ChatMessage | undefined
): Promise<ChatNotification | undefined> => {
  if (!message || message.pubkey === chat.pubkey || !isShownMessage(message.kind)) return undefined;
  if (message.created_at < now() - FRESH_SECONDS) return undefined;
  const conversation = chat.conversation(message.conversation);
  if (!conversation || isMuted(await chat.settings(conversation.id))) return undefined;
  const entries = timeline(chat.messages(conversation.id), chat.pubkey);
  const mark = effectiveReadMark(entries, chat.pubkey, await chat.readUpTo(conversation.id));
  if (isMessageRead(message, mark, entries, chat.pubkey)) return undefined;
  return { pubkey: chat.pubkey, conversation, message };
};

/**
 * Calls `notify` for each new message to any of the accounts, except one's own, muted chats',
 * those already marked read (including on another device), and those `isShown` says the user is
 * looking at
 */
export function notifyMessages(
  chats: readonly Chat[],
  notify: (notification: ChatNotification) => void,
  isShown: (notification: ChatNotification) => boolean = () => false
): () => void {
  const stops = chats.map((chat) =>
    chat.subscribe(async ({ message }) => {
      const notification = await notificationFor(chat, message);
      if (notification && !isShown(notification)) notify(notification);
    })
  );
  return () => {
    for (const stop of stops) stop();
  };
}
