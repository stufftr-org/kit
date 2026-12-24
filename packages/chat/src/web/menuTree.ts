/** What belongs together in the list, as one `<str-tree>`: today chats, each with the user's threads */

import '@stufftr/ui/web/tree';
import type { TreeItem } from '@stufftr/ui/web/tree';
import { html } from 'lit';
import type { ChatListEntry } from '../communities';
import { conversationName, previewText } from '../people';
import { isMuted } from '../settings';
import type { ConversationSummary } from '../summary';
import type { ChatMessages } from './chatMessages';

type Tree = Extract<ChatListEntry, { type: 'tree' }>;

export interface MenuTreeContext {
  messages: ChatMessages;
  self: string;
  /** Ids that are folded: trees, and chats with their threads */
  folded: ReadonlySet<string>;
  /** The open conversation, and thread in it */
  selected: string | undefined;
  thread: string | undefined;
  select: (summary: ConversationSummary, thread?: string) => void;
  fold: (id: string, folded: boolean) => void;
}

/** A thread's item: message ids are hex, so the last space ends the conversation's id */
const threadItem = (conversation: string, thread: string): string => `${conversation} ${thread}`;

const chatItem = (
  { conversation, settings, unread, threads }: ConversationSummary,
  { messages: m, self, folded }: MenuTreeContext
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

export const menuTree = (tree: Tree, context: MenuTreeContext) => {
  const { messages: m, folded, selected, thread, select, fold } = context;
  const picked = (id: string): void => {
    for (const summary of tree.chats) {
      const { conversation, threads } = summary;
      const of = threads.find((t) => threadItem(conversation.id, t.root.message.id) === id);
      if (conversation.id === id || of) select(summary, of?.root.message.id);
    }
  };
  const open = tree.chats.find((c) => c.conversation.id === selected);
  // A thread the user isn't in has no item: its chat is marked
  const inList = open?.threads.some((t) => t.root.message.id === thread);
  const item: TreeItem = {
    id: tree.id,
    label: tree.title,
    picture: tree.picture ?? '',
    group: true,
    folded: folded.has(tree.id),
    children: tree.chats.map((c) => chatItem(c, context)),
  };
  return html`<str-tree
    exportparts="container: content, item: card, avatar, badge"
    required
    .label=${tree.title}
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
