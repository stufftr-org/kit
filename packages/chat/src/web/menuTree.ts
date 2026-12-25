/** What belongs together in the list, as one `<str-tree>`: today chats, each with the user's threads */

import '@stufftr/ui/web/tree';
import type { TreeItem } from '@stufftr/ui/web/tree';
import { html } from 'lit';
import type { ChatMessages } from '../chatMessages';
import type { ChatListEntry } from '../communities';
import { conversationName, previewText } from '../people';
import { isMuted } from '../settings';
import type { ConversationSummary } from '../summary';
import { type ListAction, listActions } from './listMenu';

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
  /** Ids of the trees muted as a whole */
  muted: ReadonlySet<string>;
  fold: (id: string, folded: boolean) => void;
  act: (action: ListAction, summary: ConversationSummary) => void;
  /** Shows the tree's details; the chat is one of its */
  details: (summary: ConversationSummary) => void;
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
    ...(settings.pinned ? [{ text: '📌' }] : []),
    ...(isMuted(settings) ? [{ text: '🔕' }] : []),
  ],
  actions: listActions(settings, m),
  children: threads.map((t) => ({
    id: threadItem(conversation.id, t.root.message.id),
    label: previewText(t.root.text) || m.thread,
    note: '💬',
    count: t.unread,
  })),
});

export const menuTree = (tree: Tree, context: MenuTreeContext) => {
  const { messages: m, folded, muted, selected, thread, select, fold, act, details } = context;
  const acted = (id: string, action: ListAction): void => {
    const { chats } = tree;
    const chat = chats.find((c) => c.conversation.id === id);
    // The tree goes on without a deleted chat
    const any = chats.find((c) => c.conversation.closed !== 'deleted') ?? chats[0];
    if (chat) act(action, chat);
    else if (any) details(any);
  };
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
    badges: muted.has(tree.id) ? [{ text: '🔕' }] : [],
    actions: [{ id: 'details', label: m.showDetails }],
    children: tree.chats.map((c) => chatItem(c, context)),
  };
  return html`<str-tree
    exportparts="container: content, item: card, avatar, badge, button"
    required
    .label=${tree.title}
    .items=${[item]}
    .selected=${open && selected ? (thread && inList ? threadItem(selected, thread) : selected) : ''}
    .messages=${{ count: m.unread, actionsOf: m.optionsFor }}
    @str-tree-action=${(e: CustomEvent<{ id: string; action: ListAction }>) => {
      e.stopPropagation();
      acted(e.detail.id, e.detail.action);
    }}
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
