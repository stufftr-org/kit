/** Finding one of the account's chats by name, e.g. to share something into it (#1005) */

import type { BoxSearch, SearchResult } from '@stufftr/ui';
import type { Chat } from './chat';
import { type ChatMessages, DEFAULT_CHAT_MESSAGES } from './chatMessages';
import { matchesSearch } from './listFilter';
import { conversationName, conversationPicture } from './people';

/** The account's chats, newest first, for `<str-search-box>`; a result's id is the chat's */
export const chatSearch = (
  chat: Chat,
  label = 'Chats',
  messages: ChatMessages = DEFAULT_CHAT_MESSAGES
): Omit<BoxSearch, 'id'> => ({
  label,
  near: async (query) => {
    const nicknames = chat.nicknames();
    return (await chat.list())
      .filter((summary) => matchesSearch(summary, query, chat.pubkey, nicknames))
      .map(({ conversation, settings, level }): SearchResult => {
        const { title } = settings;
        const picture = conversationPicture(conversation, chat.pubkey);
        return {
          id: conversation.id,
          label: conversationName(conversation, chat.pubkey, messages.you, { title, nicknames }),
          note: messages.levels[level],
          ...(picture ? { picture } : {}),
        };
      });
  },
  // They are all on the device: nothing more to ask for
  search: async () => [],
});
