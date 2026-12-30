/** The rows of the user's chats, and of the requests that aren't among them yet */

import type { Requests } from './requests';
import { type ConversationSummary, sortSummaries, summarize } from './summary';
import type { ChatMessage, ChatTransport, Conversation, TransportId } from './types';

interface ChatListContext {
  pubkey: string;
  conversations: ReadonlyMap<string, Conversation>;
  messages: ReadonlyMap<string, ReadonlyMap<string, ChatMessage>>;
  transportOf: (id: TransportId) => ChatTransport | undefined;
  requests: Requests;
}

export function chatList(context: ChatListContext) {
  const { pubkey, conversations, messages, transportOf, requests } = context;
  const summaries = async (isRequest: boolean): Promise<ConversationSummary[]> => {
    const people = requests.people();
    const all = await Promise.all(
      [...conversations.values()].map(async (conversation) => {
        const transport = transportOf(conversation.transport);
        return summarize({
          conversation,
          level: transport?.level ?? 'public',
          hasThreads: !!transport?.capabilities.threads,
          messages: [...(messages.get(conversation.id)?.values() ?? [])],
          settings: await requests.settings(conversation.id, people),
          pubkey,
        });
      })
    );
    const wanted = isRequest ? 'pending' : 'accepted';
    return sortSummaries(
      all.filter(({ settings: { request = 'accepted' } }) => request === wanted)
    );
  };
  return { list: () => summaries(false), requests: () => summaries(true) };
}
