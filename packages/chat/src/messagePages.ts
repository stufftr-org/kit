/**
 * A chat's messages kept in a history (`historyLog`), in pages of several: read into the chat,
 * tidied of what disappeared or was deleted, and what isn't kept yet added. The same for the user's
 * own copy and a group's shared one; what differs, who may write and what counts, are the rules.
 */

import type { Result } from '@stufftr/core/helpers/result';
import { mergeAll } from '@stufftr/core/helpers/stores';
import type { Chat } from './chat';
import { isExpired } from './disappearing';
import type { HistoryEntry, HistoryLog } from './historyLog';
import { inParts } from './historyParts';
import type { ChatMessage } from './types';

export interface PageRules {
  /** An entry's messages, of one chat; none: it isn't a page, or not one to trust */
  read: (entry: HistoryEntry) => ChatMessage[];
  /** What a new page is called */
  nameOf: (page: readonly ChatMessage[]) => string;
  /** Signs and writes a page; `at`: replaces it there */
  put: (name: string, page: readonly ChatMessage[], at?: string) => Promise<Result<void>>;
  /** Whether the user may change this page */
  isMine: (entry: HistoryEntry) => Promise<boolean>;
}

/** What the user has of a chat here */
interface PagesOf {
  /** Kept messages come into the chat */
  reads: boolean;
  /** Messages the user deleted, by id */
  removed?: readonly string[];
}

export interface MessagePages {
  /** Reads every page, and rewrites the user's without what is gone */
  read: (of: (conversation: string) => PagesOf) => Promise<void>;
  /** Adds the chat's messages that aren't kept; true when all are */
  save: (conversation: string, saves?: (message: ChatMessage) => boolean) => Promise<boolean>;
  /** Takes the user's pages of a chat out */
  drop: (conversation: string) => Promise<void>;
}

const now = (): number => Math.floor(Date.now() / 1000);

export function messagePages(chat: Chat, log: HistoryLog, rules: PageRules): MessagePages {
  const saved = new Set<string>();
  const keyOf = (m: ChatMessage): string => `${m.conversation} ${m.id}`;
  const stays = (m: ChatMessage): boolean =>
    !isExpired(m, chat.conversation(m.conversation), now());

  const pages = async () =>
    (await log.entries()).flatMap((entry) => {
      const messages = rules.read(entry);
      const conversation = messages[0]?.conversation;
      return conversation === undefined ? [] : [{ entry, conversation, messages }];
    });
  const rewrite = async (entry: HistoryEntry, messages: ChatMessage[]): Promise<void> => {
    if (await rules.isMine(entry)) await rules.put(entry.name, messages, entry.at);
  };

  return {
    read: async (of) => {
      for (const { entry, conversation, messages } of await pages()) {
        const { reads, removed = [] } = of(conversation);
        const left = mergeAll([{ items: messages, removed }], (m) => m.id).items.filter(stays);
        if (left.length < messages.length) await rewrite(entry, left);
        for (const m of left) saved.add(keyOf(m));
        if (reads) chat.restore(left);
      }
    },
    save: async (conversation, saves = () => true) => {
      let isKept = true;
      const unsaved = chat
        .messages(conversation, { blocked: true })
        .filter((m) => m.state !== 'sending' && m.state !== 'failed')
        .filter((m) => !saved.has(keyOf(m)) && stays(m) && saves(m));
      for (const page of inParts(unsaved)) {
        if ((await rules.put(rules.nameOf(page), page)).success) {
          for (const m of page) saved.add(keyOf(m));
        } else isKept = false;
      }
      return isKept;
    },
    drop: async (conversation) => {
      for (const page of await pages()) {
        if (page.conversation === conversation) await rewrite(page.entry, []);
      }
      for (const key of [...saved]) if (key.startsWith(`${conversation} `)) saved.delete(key);
    },
  };
}
