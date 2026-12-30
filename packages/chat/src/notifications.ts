/**
 * Notifications of new messages. While the app is open they come from the chat itself, for every
 * account (`notifyMessages`); what reaches a closed app needs a push service, which an app may
 * add as a driver. No driver and no server is built in.
 */

import type { Chat } from './chat';
import { communityKey } from './communities';
import { isShownMessage } from './messages';
import { isNewRequest, REQUESTS_ID } from './requests';
import { now } from './rumor';
import { type ChatSettings, isMuted } from './settings';
import { joinedThreads } from './threads';
import { threadOf } from './threadTags';
import { byTime, timeline, unreadCount } from './timeline';
import type { ChatMessage, Conversation } from './types';

export interface ChatNotification {
  /** The account it's for */
  pubkey: string;
  conversation: Conversation;
  /** Not there: somebody the user doesn't know invites them (`conversation.invitedBy`) */
  message?: ChatMessage;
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

const isFresh = (at = 0): boolean => at >= now() - FRESH_SECONDS;

const isFreshInvitation = ({ invitedBy, invitedAt }: Conversation): boolean =>
  !!invitedBy && isFresh(invitedAt);

/** From someone else, just written, and nothing a moderator took away */
const isNews = ({ pubkey }: Chat, message: ChatMessage): boolean =>
  message.pubkey !== pubkey &&
  isShownMessage(message.kind) &&
  !message.hidden &&
  isFresh(message.created_at);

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
  message: ChatMessage | undefined,
  settings: ChatSettings
): Promise<boolean> => {
  if (!message || isMuted(settings) || (await isCommunityMuted(chat, conversation))) return false;
  if (isRead(chat, message, settings)) return false;
  const thread = threadOf(message);
  if (!thread) return true;
  if (settings.threads?.[thread]?.muted) return false;
  const joined = joinedThreads(chat.messages(conversation.id), chat.pubkey, settings.threads);
  return joined.some(({ root }) => root.message.id === thread);
};

/** A stranger's invitation or first message, once the user unmuted requests */
const isWantedRequest = async (
  chat: Chat,
  conversation: Conversation,
  message: ChatMessage | undefined,
  settings: ChatSettings,
  asked: Set<string>
): Promise<boolean> => {
  const isWantedNow =
    isNewRequest(conversation, settings) &&
    !chat.isBlocked(conversation.invitedBy ?? '') &&
    !(message && chat.messages(conversation.id).some((m) => byTime(m, message) < 0)) &&
    !isMuted(await chat.settings(REQUESTS_ID)) &&
    !asked.has(conversation.id);
  if (isWantedNow) asked.add(conversation.id);
  return isWantedNow;
};

/** By the user's answer to the chat; `asked`: requests that notified already */
const WANTS = {
  accepted: isWanted,
  pending: isWantedRequest,
  declined: async () => false,
};

type Notify = (notification: ChatNotification) => void;

/** Tells the news of one account's chats */
function follow(chat: Chat, tell: Notify): () => void {
  const asked = new Set<string>();
  return chat.subscribe(async ({ conversation: id, message }) => {
    const conversation = chat.conversation(message?.conversation ?? id ?? '');
    if (!conversation) return;
    if (!(message ? isNews(chat, message) : isFreshInvitation(conversation))) return;
    const settings = await chat.settings(conversation.id);
    const wants = WANTS[settings.request ?? 'accepted'];
    if (!(await wants(chat, conversation, message, settings, asked))) return;
    tell({ pubkey: chat.pubkey, conversation, ...(message ? { message } : {}) });
  });
}

/**
 * Calls `notify` for each new message to any of the accounts, except one's own, those read or
 * answered on another device where the sync has caught up, muted chats' and threads',
 * those a moderator took away, those in threads the user isn't in, and those `isShown` says the user is looking at.
 * A request (`Chat.requests`) notifies once, and only while requests aren't muted
 */
export function notifyMessages(
  chats: readonly Chat[],
  notify: Notify,
  isShown: (notification: ChatNotification) => boolean = () => false
): () => void {
  const stops = chats.map((chat) =>
    follow(chat, (notification) => {
      if (!isShown(notification)) notify(notification);
    })
  );
  return () => {
    for (const stop of stops) stop();
  };
}
