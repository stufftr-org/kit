/**
 * Threads: replies to a message that show under it instead of in the channel (NIP-22 comments,
 * kind 1111: `E` is the thread's first message, `e` the one answered). Only where the transport
 * has them (`capabilities.threads`).
 */

import { tagValue } from '@stufftr/core/nostr/tags';
import type { Chat } from './chat';
import type { ThreadSettings } from './settings';
import { repliesByThread, THREAD_KIND } from './threadTags';
import { type TimelineEntry, timeline } from './timeline';
import type { ChatMessage, MessageDraft, Rumor } from './types';

type MessageRef = Pick<Rumor, 'id' | 'pubkey' | 'kind'>;

/** `draft` as a reply in the thread of `root`; `to` is the message it answers */
export const threadReply = (
  root: MessageRef,
  draft: MessageDraft,
  to: MessageRef = root
): MessageDraft => ({
  ...draft,
  kind: THREAD_KIND,
  tags: [
    ['E', root.id, '', root.pubkey],
    ['K', String(root.kind)],
    ['P', root.pubkey],
    ['e', to.id, '', to.pubkey],
    ['k', String(to.kind)],
    ['p', to.pubkey],
    // What it answers is in `e` already
    ...(draft.tags ?? []).filter(([name, value]) => name !== 'q' || value !== to.id),
  ],
});

/** The same chat, but what is written goes into the thread; reactions, edits and the like don't */
export const inThread = (chat: Chat, root: MessageRef): Chat => ({
  ...chat,
  send: (id, draft) => {
    if (draft.kind !== undefined) return chat.send(id, draft);
    const answered = tagValue(draft.tags ?? [], 'q');
    const to = answered ? chat.messages(id).find((m) => m.id === answered) : undefined;
    return chat.send(id, threadReply(root, draft, to));
  },
});

/** A thread the user is in */
export interface JoinedThread {
  root: TimelineEntry;
  /** The newest reply, if there is one */
  last?: ChatMessage;
  replies: number;
  unread: number;
}

export type ThreadChoices = Readonly<Record<string, ThreadSettings>>;

/**
 * Whether the user is in the thread: joined with the menu, or its first message is theirs, or
 * they wrote in it. Leaving counts until they write in it again; what others write doesn't
 * bring it back.
 */
export function isJoined(
  root: Pick<ChatMessage, 'pubkey'>,
  replies: readonly ChatMessage[],
  reader: string,
  choice: ThreadSettings = {}
): boolean {
  if (choice.joined) return true;
  const wrote = Math.max(
    -1,
    ...replies.filter((m) => m.pubkey === reader).map((m) => m.created_at)
  );
  if (choice.joined === false) return wrote > (choice.at ?? 0);
  return wrote >= 0 || (root.pubkey === reader && replies.length > 0);
}

/**
 * The threads the user is in, the one with the newest reply first. A thread whose first message
 * isn't on this device is left out: there is nothing to show for it.
 */
export function joinedThreads(
  messages: readonly ChatMessage[],
  reader: string,
  choices: ThreadChoices = {}
): JoinedThread[] {
  const replies = repliesByThread(messages);
  const wanted = new Set([
    ...replies.keys(),
    ...Object.keys(choices).filter((id) => choices[id]?.joined),
  ]);
  if (wanted.size === 0) return [];
  const newest = (t: JoinedThread) => (t.last ?? t.root.message).created_at;
  return timeline(messages, reader)
    .filter(
      ({ message, deleted }) =>
        wanted.has(message.id) &&
        !(deleted && !replies.has(message.id)) &&
        isJoined(message, replies.get(message.id) ?? [], reader, choices[message.id])
    )
    .map((root): JoinedThread => {
      const { id } = root.message;
      const readAt = choices[id]?.readAt ?? 0;
      const shown = timeline(messages, reader, { thread: id }).filter(
        (e) => e.message.id !== id && !e.deleted
      );
      const last = shown.at(-1)?.message;
      return {
        root,
        ...(last ? { last } : {}),
        replies: shown.length,
        unread: shown.filter((e) => e.message.pubkey !== reader && e.message.created_at > readAt)
          .length,
      };
    })
    .sort((a, b) => newest(b) - newest(a));
}
