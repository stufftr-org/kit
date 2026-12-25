/**
 * @stufftr/chat/menu - The chats in an app's menu (#718): a page's section that places the chat
 * list (`StrChatList`) shows the user's chats as entries, "New chat" beside its name and the
 * notices above. A stub: the elements load when a menu shows them.
 */

import { registerMenuEntries } from '@stufftr/plugins/menu';

const asNumber = (detail: unknown): number => (typeof detail === 'number' ? detail : 0);

registerMenuEntries({
  id: 'str-chat-list',
  tagName: 'str-chat-rows',
  header: 'str-chat-new',
  above: 'str-chat-notices',
  event: 'chat-select',
  picked: (detail) => (detail as { id?: string } | undefined)?.id,
  count: { event: 'chat-unread', read: asNumber },
  pins: {
    only: { pins: 'only' },
    rest: { pins: 'none' },
    event: 'chat-pinned',
    read: asNumber,
  },
  load: () => import('./web'),
});
