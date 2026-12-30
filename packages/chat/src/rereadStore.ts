/** Chats and messages that come from elsewhere than a transport: the store, or a copy */

import type { ChatListener } from './chat';
import type { KeptMessages } from './keptMessages';
import type { ChatStore } from './store';
import type { ChatMessage, Conversation, TransportId } from './types';

/** What the device keeps of a transport's chats, read again: another tab had them until now */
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

/** Adds the messages that aren't here yet, of a shared history or a backup with its chats */
export function restoreMessages(
  store: Pick<ChatStore, 'putMessage'>,
  restored: readonly ChatMessage[],
  isExpired: (message: ChatMessage) => boolean,
  chat: {
    conversations: ReadonlyMap<string, Conversation>;
    messages: KeptMessages['all'];
    addConversation: (conversation: Conversation, saved: boolean) => void;
    keep: KeptMessages['keep'];
    notify: ChatListener;
  },
  chats: readonly Conversation[] = []
): void {
  for (const c of chats) if (!chat.conversations.has(c.id)) chat.addConversation(c, true);
  const added = restored.filter(
    (m) => !chat.messages.get(m.conversation)?.has(m.id) && !isExpired(m)
  );
  for (const message of added) void store.putMessage(chat.keep(message).kept);
  for (const conversation of new Set(added.map((m) => m.conversation))) {
    chat.notify({ conversation });
  }
}
