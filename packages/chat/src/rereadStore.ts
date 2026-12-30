/** What the device keeps of a transport's chats, read again: another tab had them until now */

import type { ChatListener } from './chat';
import type { KeptMessages } from './keptMessages';
import type { ChatStore } from './store';
import type { Conversation, TransportId } from './types';

export async function rereadStore(
  store: ChatStore,
  transport: TransportId,
  chat: {
    conversations: ReadonlyMap<string, Conversation>;
    addConversation: (conversation: Conversation) => void;
    keep: KeptMessages['keep'];
    drop: (id: string) => Promise<void>;
    notify: ChatListener;
  }
): Promise<void> {
  const kept = (await store.conversations()).filter((c) => c.transport === transport);
  // Left or deleted in the other tab
  const gone = [...chat.conversations.values()].filter(
    (c) => c.transport === transport && !kept.some(({ id }) => id === c.id)
  );
  for (const { id } of gone) await chat.drop(id);
  for (const conversation of kept) {
    chat.addConversation(conversation);
    for (const message of await store.messages(conversation.id)) chat.keep(message);
    chat.notify({ conversation: conversation.id });
  }
}
