/** The chat list's levels: trees of chats that belong together, and those with the user's threads */

import { communityPicture } from './people';
import type { ConversationSummary } from './summary';
import type { Conversation } from './types';

/** Chats of their own as they are, and those that belong together as a tree, e.g. a community's channels */
export type ChatListEntry =
  | { type: 'chat'; id: string; summary: ConversationSummary }
  | {
      type: 'tree';
      /** Also where its own settings are kept (`folded`) */
      id: string;
      title: string;
      picture?: string;
      chats: readonly ConversationSummary[];
    };

/** A community's id as a page or a filter names it: `<transport>:<its id>` */
export const communityId = ({
  transport,
  community,
}: Pick<Conversation, 'transport' | 'community'>): string | undefined =>
  community ? `${transport}:${community.id}` : undefined;

/** The id a community's settings are kept under: two transports may use the same one */
export const communityKey = ({
  transport,
  community,
}: Pick<Conversation, 'transport' | 'community'>): string | undefined =>
  community ? `community:${transport}:${community.id}` : undefined;

/** What goes from the device with a closed chat: with one the user was removed from, its community's */
export function closedWith(id: string, all: readonly Conversation[]): Conversation[] {
  const chat = all.find((c) => c.id === id);
  const key = chat?.closed === 'removed' && communityKey(chat);
  return all.filter((c) => c.closed && (c.id === id || (key && communityKey(c) === key)));
}

const nameOf = ({ conversation, settings }: ConversationSummary): string =>
  settings.title || conversation.title || conversation.target;

/**
 * A tree stands where the first of its chats does, so with the newest message on top; its
 * chats are by name, or they would change places with every message.
 */
export function chatListEntries(list: readonly ConversationSummary[]): ChatListEntry[] {
  const trees = new Map<string, ConversationSummary[]>();
  const entries: ChatListEntry[] = [];
  for (const summary of list) {
    const { conversation } = summary;
    const id = communityKey(conversation);
    if (!id) {
      entries.push({ type: 'chat', id: conversation.id, summary });
      continue;
    }
    const known = trees.get(id);
    if (known) {
      known.push(summary);
      continue;
    }
    const chats = [summary];
    trees.set(id, chats);
    const picture = communityPicture(conversation);
    entries.push({
      type: 'tree',
      id,
      title: conversation.community?.title || conversation.transport,
      ...(picture ? { picture } : {}),
      chats,
    });
  }
  for (const chats of trees.values()) {
    chats.sort((a, b) => nameOf(a).localeCompare(nameOf(b)));
  }
  return entries;
}
