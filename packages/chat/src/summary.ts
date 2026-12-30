/** The rows of the chat list: a conversation with its last message and what is unread */

import { isNewRequest } from './requests';
import type { ChatSettings } from './settings';
import { type JoinedThread, joinedThreads } from './threads';
import { timeline, unreadCount } from './timeline';
import type { ChatMessage, Conversation, SecurityLevel } from './types';

export interface ConversationSummary {
  conversation: Conversation;
  level: SecurityLevel;
  settings: ChatSettings;
  last?: ChatMessage;
  /** The last message's text as shown (edited, or empty when deleted) */
  lastText: string;
  /** Without what is in threads: each of those counts its own */
  unread: number;
  /** The threads the user is in, where the transport has threads */
  threads: readonly JoinedThread[];
  /** The user's chat with a person they blocked */
  isBlocked?: boolean;
}

/** Pinned first, then the newest; archived ones last */
export const sortSummaries = (list: readonly ConversationSummary[]): ConversationSummary[] =>
  [...list].sort(
    (a, b) =>
      Number(a.settings.archived ?? false) - Number(b.settings.archived ?? false) ||
      Number(b.settings.pinned ?? false) - Number(a.settings.pinned ?? false) ||
      (b.last?.created_at ?? 0) - (a.last?.created_at ?? 0)
  );

interface SummaryInput {
  conversation: Conversation;
  level: SecurityLevel;
  hasThreads: boolean;
  messages: readonly ChatMessage[];
  settings: ChatSettings;
  pubkey: string;
  isBlocked?: boolean;
}

export function summarize(input: SummaryInput): ConversationSummary {
  const { conversation, level, hasThreads, messages, settings, pubkey, isBlocked } = input;
  const hidden = new Set(settings.hiddenMessages ?? []);
  const kept = messages.filter((m) => !hidden.has(m.id));
  // Hidden by someone else: neither the last message nor unread
  const entries = timeline(kept, pubkey).filter((e) => !e.hidden);
  const last = entries.at(-1);
  const isRequest = settings.request === 'pending';
  return {
    conversation,
    level,
    settings,
    ...(last ? { last: last.message } : {}),
    lastText: last?.text ?? '',
    unread: isRequest
      ? Number(isNewRequest(conversation, settings))
      : unreadCount(entries, pubkey, settings.readAt),
    threads: hasThreads ? joinedThreads(kept, pubkey, settings.threads) : [],
    ...(isBlocked ? { isBlocked } : {}),
  };
}
