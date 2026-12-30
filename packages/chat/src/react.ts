/** @stufftr/chat/react - Chats as React components */

import { strComponent } from '@stufftr/ui/react';
import type { StrAskToJoin as AskToJoinElement } from './web/askToJoinElement';
import type { NostrChat } from './web/chatElement';
import type { NostrChatList } from './web/listElement';
import type { NostrChatPanel } from './web/panelElement';

const CHAT_EVENTS = { onOpen: 'chat-open', onLeft: 'chat-left', onThread: 'chat-thread' } as const;

/** One chat; `onThread` gets the id of the thread’s first message, or empty for the channel */
export const StrChat = /* @__PURE__ */ strComponent<NostrChat, typeof CHAT_EVENTS>(
  'str-chat',
  () => import('./web/chatElement'),
  CHAT_EVENTS
);

const CHAT_LIST_EVENTS = {
  onSelect: 'chat-select',
  onThread: 'chat-thread',
  onMessage: 'chat-message',
  onLeft: 'chat-left',
} as const;

/** The account’s chats */
export const StrChatList = /* @__PURE__ */ strComponent<NostrChatList, typeof CHAT_LIST_EVENTS>(
  'str-chat-list',
  () => import('./web/listElement'),
  CHAT_LIST_EVENTS
);

/** The list and the open chat */
export const StrChatPanel = /* @__PURE__ */ strComponent<NostrChatPanel>(
  'str-chat-panel',
  () => import('./web/panelElement')
);

/** "Ask to join" a group, for a public page */
export const StrAskToJoin = /* @__PURE__ */ strComponent<AskToJoinElement>(
  'str-ask-to-join',
  () => import('./web/askToJoinElement')
);
