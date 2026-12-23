/**
 * Notifications of new messages. While the app is open they come from the chat itself, for every
 * account (`notifyMessages`); what reaches a closed app needs a push service, which an app may
 * add as a driver. No driver and no server is built in.
 */

import type { Chat } from './chat';
import { communityKey } from './communities';
import { isShownMessage } from './messages';
import { now } from './rumor';
import { isMuted } from './settings';
import { joinedThreads } from './threads';
import { threadOf } from './threadTags';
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

/**
 * Calls `notify` for each new message to any of the accounts, except one's own, muted chats',
 * those in threads the user isn't in, and those `isShown` says the user is looking at
 */
export function notifyMessages(
  chats: readonly Chat[],
  notify: (notification: ChatNotification) => void,
  isShown: (notification: ChatNotification) => boolean = () => false
): () => void {
  const stops = chats.map((chat) =>
    chat.subscribe(async ({ message }) => {
      if (!message || message.pubkey === chat.pubkey || !isShownMessage(message.kind)) return;
      if (message.created_at < now() - FRESH_SECONDS) return;
      const conversation = chat.conversation(message.conversation);
      if (!conversation) return;
      const settings = await chat.settings(conversation.id);
      if (isMuted(settings) || (await isCommunityMuted(chat, conversation))) return;
      const thread = threadOf(message);
      if (thread) {
        const joined = joinedThreads(chat.messages(conversation.id), chat.pubkey, settings.threads);
        if (!joined.some(({ root }) => root.message.id === thread)) return;
      }
      const notification = { pubkey: chat.pubkey, conversation, message };
      if (!isShown(notification)) notify(notification);
    })
  );
  return () => {
    for (const stop of stops) stop();
  };
}
