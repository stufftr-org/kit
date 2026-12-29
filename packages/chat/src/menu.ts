/**
 * @stufftr/chat/menu - The chats in an app's menu (#718): a page's section that places the chat
 * list (`StrChatList`) shows the user's chats as entries, "New chat" beside its name and the
 * notices above. The elements beside the entries load when a menu shows them.
 */

import { registerMenuEntries } from '@stufftr/plugins/menu';
import { chatMenuSource } from './browser/menuSource';

registerMenuEntries({
  id: 'str-chat-list',
  source: chatMenuSource,
  header: 'str-chat-new',
  above: 'str-chat-notices',
  panel: 'str-chat-list-details',
  opens: { event: 'chat-select', id: (detail) => (detail as { id?: string } | undefined)?.id },
  load: () => import('./web'),
});
