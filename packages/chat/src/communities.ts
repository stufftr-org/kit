/** The chat list's levels: communities with their channels, and those with the user's threads */

import type { ConversationSummary } from './summary';
import type { Conversation } from './types';

/** Chats of their own as they are, and the channels of a community together */
export type ChatListEntry =
  | { type: 'chat'; id: string; summary: ConversationSummary }
  | {
      type: 'community';
      /** Also where its own settings are kept (`folded`) */
      id: string;
      title: string;
      picture?: string;
      channels: readonly ConversationSummary[];
    };

/** The id a community's settings are kept under: two transports may use the same one */
export const communityKey = ({
  transport,
  community,
}: Pick<Conversation, 'transport' | 'community'>): string | undefined =>
  community ? `community:${transport}:${community.id}` : undefined;

const nameOfChannel = ({ conversation, settings }: ConversationSummary): string =>
  settings.title || conversation.title || conversation.target;

/**
 * A community stands where the first of its channels does, so with the newest message on top; its
 * channels are by name, or they would change places with every message.
 */
export function chatListEntries(list: readonly ConversationSummary[]): ChatListEntry[] {
  const communities = new Map<string, ConversationSummary[]>();
  const entries: ChatListEntry[] = [];
  for (const summary of list) {
    const { conversation } = summary;
    const id = communityKey(conversation);
    if (!id) {
      entries.push({ type: 'chat', id: conversation.id, summary });
      continue;
    }
    const known = communities.get(id);
    if (known) {
      known.push(summary);
      continue;
    }
    const channels = [summary];
    communities.set(id, channels);
    const { title, picture } = conversation.community ?? {};
    entries.push({
      type: 'community',
      id,
      title: title || conversation.transport,
      ...(picture ? { picture } : {}),
      channels,
    });
  }
  for (const channels of communities.values()) {
    channels.sort((a, b) => nameOfChannel(a).localeCompare(nameOfChannel(b)));
  }
  return entries;
}
