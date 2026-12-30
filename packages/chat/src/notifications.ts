/**
 * Notifications of new messages. While the app is open they come from the chat itself, for every
 * account (`notifyMessages`); what reaches a closed app needs a push service, which an app may
 * add as a driver. No driver and no server is built in.
 */

import type { Chat } from './chat';
import { communityKey } from './communities';
import { isShownMessage } from './messages';
import { now } from './rumor';
import { type ChatSettings, isMuted } from './settings';
import { joinedThreads } from './threads';
import { threadOf } from './threadTags';
import { timeline, unreadCount } from './timeline';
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

/** The whole community, also channels that came later */
const isCommunityMuted = async (chat: Chat, conversation: Conversation): Promise<boolean> => {
  const community = communityKey(conversation);
  return !!community && isMuted(await chat.settings(community));
};

/** Older messages arrive while the chat loads: they aren't news */
const FRESH_SECONDS = 120;

/** From someone else, just written, and nothing a moderator took away */
const isNews = ({ pubkey }: Chat, message: ChatMessage): boolean =>
  message.pubkey !== pubkey &&
  isShownMessage(message.kind) &&
  !message.hidden &&
  message.created_at >= now() - FRESH_SECONDS;

/** The user read it, or answered after it, maybe on another device (#629); as the list counts */
const isRead = (
  chat: Chat,
  message: ChatMessage,
  { readAt, threads }: Pick<ChatSettings, 'readAt' | 'threads'>
): boolean => {
  const thread = threadOf(message);
  const own = chat
    .messages(message.conversation)
    .filter((m) => m.pubkey === chat.pubkey && threadOf(m) === thread);
  const entries = timeline([...own, message], chat.pubkey, thread ? { thread } : {});
  return unreadCount(entries, chat.pubkey, thread ? threads?.[thread]?.readAt : readAt) === 0;
};

/** Not read yet, nor in a muted chat, community or thread, nor in a thread the user isn't in */
const isWanted = async (
  chat: Chat,
  conversation: Conversation,
  message: ChatMessage
): Promise<boolean> => {
  const settings = await chat.settings(conversation.id);
  // A stranger doesn't get the user's attention by writing: it's in the list's requests
  if (settings.request && settings.request !== 'accepted') return false;
  if (isMuted(settings) || (await isCommunityMuted(chat, conversation))) return false;
  if (isRead(chat, message, settings)) return false;
  const thread = threadOf(message);
  if (!thread) return true;
  if (settings.threads?.[thread]?.muted) return false;
  const joined = joinedThreads(chat.messages(conversation.id), chat.pubkey, settings.threads);
  return joined.some(({ root }) => root.message.id === thread);
};

/**
 * Calls `notify` for each new message to any of the accounts, except one's own, those read or
 * answered on another device where the sync has caught up, muted chats' and threads',
 * those a moderator took away, those in threads the user isn't in, and those `isShown` says the user is looking at
 */
export function notifyMessages(
  chats: readonly Chat[],
  notify: (notification: ChatNotification) => void,
  isShown: (notification: ChatNotification) => boolean = () => false
): () => void {
  const stops = chats.map((chat) =>
    chat.subscribe(async ({ message }) => {
      if (!message || !isNews(chat, message)) return;
      const conversation = chat.conversation(message.conversation);
      if (!conversation || !(await isWanted(chat, conversation, message))) return;
      const notification = { pubkey: chat.pubkey, conversation, message };
      if (!isShown(notification)) notify(notification);
    })
  );
  return () => {
    for (const stop of stops) stop();
  };
}
