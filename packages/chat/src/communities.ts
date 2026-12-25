/** The chat list's levels: trees of chats that belong together, and those with the user's threads */

import { communityPicture } from './people';
import type { ConversationSummary } from './summary';
import type { Conversation } from './types';

/** Chats of their own as they are, and those that belong together as a tree, e.g. a community's channels */
export type ChatListEntry =
  | {
      type: 'chat';
      id: string;
      summary: ConversationSummary;
      /** A pinned channel shown by itself: the community it is in */
      community?: string;
    }
  | {
      type: 'tree';
      /** Also where its own settings are kept (`folded`) */
      id: string;
      title: string;
      picture?: string;
      chats: readonly ConversationSummary[];
    };

/** The id a community's settings are kept under: two transports may use the same one */
export const communityKey = ({
  transport,
  community,
}: Pick<Conversation, 'transport' | 'community'>): string | undefined =>
  community ? `community:${transport}:${community.id}` : undefined;

const nameOf = ({ conversation, settings }: ConversationSummary): string =>
  settings.title || conversation.title || conversation.target;

/**
 * Where pinned chats are shown: `first`, on top of the others (a channel also stays in its
 * community); `only` them, for a place of their own; `none`, each in its normal place
 */
export type PinnedChats = 'first' | 'only' | 'none';

const newestFirst = (a: ConversationSummary, b: ConversationSummary): number =>
  (b.last?.created_at ?? 0) - (a.last?.created_at ?? 0);

/** The list's entries with the pinned ones where `pins` says */
export function pinnedListEntries(
  list: readonly ConversationSummary[],
  pins: PinnedChats
): ChatListEntry[] {
  const byTime = [...list].sort(newestFirst);
  if (pins === 'none') return chatListEntries(byTime);
  const pinned = byTime
    .filter((s) => s.settings.pinned)
    .map((summary): ChatListEntry => {
      const { id, community } = summary.conversation;
      return community
        ? { type: 'chat', id: `pinned:${id}`, summary, community: community.title || community.id }
        : { type: 'chat', id, summary };
    });
  if (pins === 'only') return pinned;
  const rest = byTime.filter((s) => !s.settings.pinned || s.conversation.community);
  return [...pinned, ...chatListEntries(rest)];
}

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
