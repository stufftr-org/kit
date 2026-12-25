/** The rows of the chat list: a conversation with its last message and what is unread */

import type { SettingsStore } from '@stufftr/local';
import { type ChatSettings, chatSettings } from './settings';
import { type JoinedThread, joinedThreads } from './threads';
import { timeline } from './timeline';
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
  store: SettingsStore;
  pubkey: string;
}

export async function summarize(input: SummaryInput): Promise<ConversationSummary> {
  const { conversation, level, hasThreads, messages, store, pubkey } = input;
  const settings = await chatSettings(store, pubkey, conversation.id);
  const hidden = new Set(settings.hiddenMessages ?? []);
  const kept = messages.filter((m) => !hidden.has(m.id));
  // Hidden by someone else: neither the last message nor unread
  const entries = timeline(kept, pubkey).filter((e) => !e.hidden);
  const last = entries.at(-1);
  const isUnread = (m: ChatMessage) => m.pubkey !== pubkey && m.created_at > (settings.readAt ?? 0);
  return {
    conversation,
    level,
    settings,
    ...(last ? { last: last.message } : {}),
    lastText: last?.text ?? '',
    unread: entries.filter((e) => isUnread(e.message)).length,
    threads: hasThreads ? joinedThreads(kept, pubkey, settings.threads) : [],
  };
}
