/** A community in the chat list: `<str-tree>` with its channels and the user's threads */

import '@stufftr/ui/web/tree';
import type { TreeItem } from '@stufftr/ui/web/tree';
import { html } from 'lit';
import type { ChatListEntry } from '../communities';
import { conversationName, previewText } from '../people';
import { isMuted } from '../settings';
import type { ConversationSummary } from '../summary';
import type { ChatMessages } from './chatMessages';

type Community = Extract<ChatListEntry, { type: 'community' }>;

export interface CommunityTreeContext {
  messages: ChatMessages;
  self: string;
  /** Ids that are folded: communities, and channels with their threads */
  folded: ReadonlySet<string>;
  /** The open conversation, and thread in it */
  selected: string | undefined;
  thread: string | undefined;
  select: (summary: ConversationSummary, thread?: string) => void;
  fold: (id: string, folded: boolean) => void;
}

/** A thread's item: message ids are hex, so the last space ends the conversation's id */
const threadItem = (conversation: string, thread: string): string => `${conversation} ${thread}`;

const channelItem = (
  { conversation, settings, unread, threads }: ConversationSummary,
  { messages: m, self, folded }: CommunityTreeContext
): TreeItem => ({
  id: conversation.id,
  label: conversationName(conversation, self, m.you, { title: settings.title }),
  count: unread,
  folded: folded.has(conversation.id),
  badges: [
    ...(settings.unread && unread === 0 ? [{ text: '•', title: m.markedUnread }] : []),
    ...(isMuted(settings) ? [{ text: '🔕' }] : []),
  ],
  children: threads.map((t) => ({
    id: threadItem(conversation.id, t.root.message.id),
    label: previewText(t.root.text) || m.thread,
    note: '💬',
    count: t.unread,
  })),
});

export const communityTree = (community: Community, context: CommunityTreeContext) => {
  const { messages: m, folded, selected, thread, select, fold } = context;
  const picked = (id: string): void => {
    for (const summary of community.channels) {
      if (summary.conversation.id === id) return select(summary);
      const of = summary.threads.find(
        (t) => threadItem(summary.conversation.id, t.root.message.id) === id
      );
      if (of) return select(summary, of.root.message.id);
    }
  };
  const open = community.channels.find((c) => c.conversation.id === selected);
  // A thread the user isn't in has no item: its channel is marked
  const inList = open?.threads.some((t) => t.root.message.id === thread);
  const item: TreeItem = {
    id: community.id,
    label: community.title,
    picture: community.picture ?? '',
    group: true,
    folded: folded.has(community.id),
    children: community.channels.map((c) => channelItem(c, context)),
  };
  return html`<str-tree
    exportparts="container: content, item: card, avatar, badge"
    required
    .label=${community.title}
    .items=${[item]}
    .selected=${open && selected ? (thread && inList ? threadItem(selected, thread) : selected) : ''}
    .messages=${{ count: m.unread }}
    @str-select=${(e: CustomEvent<{ selected: string }>) => {
      e.stopPropagation();
      picked(e.detail.selected);
    }}
    @str-fold=${(e: CustomEvent<{ id: string; folded: boolean }>) => {
      e.stopPropagation();
      fold(e.detail.id, e.detail.folded);
    }}
  ></str-tree>`;
};
