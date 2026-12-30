/** The rows of the user's chats, and of the requests that aren't among them yet */

import type { Blocked } from './blocked';
import type { Requests } from './requests';
import { type ConversationSummary, sortSummaries, summarize } from './summary';
import type { ChatMessage, ChatTransport, Conversation, TransportId } from './types';

interface ChatListContext {
  pubkey: string;
  conversations: ReadonlyMap<string, Conversation>;
  /** A chat's messages, without those of blocked people */
  shown: (id: string) => readonly ChatMessage[];
  transportOf: (id: TransportId) => ChatTransport | undefined;
  requests: Requests;
  blocked: Pick<Blocked, 'has' | 'isWith'>;
}

export function chatList(context: ChatListContext) {
  const { pubkey, conversations, shown, transportOf, requests, blocked } = context;
  /** Only blocked people ask */
  const isUnwanted = ({ id, invitedBy }: Conversation): boolean =>
    invitedBy ? blocked.has(invitedBy) : shown(id).length === 0;
  /** A blocked person's chat stays in the list, which has a filter for them, also as a request */
  const isIn = (isRequest: boolean, summary: ConversationSummary): boolean => {
    const { conversation, isBlocked, settings } = summary;
    const { request = 'accepted' } = settings;
    if (request !== 'pending') return !isRequest && request === 'accepted';
    return isRequest ? !isBlocked && !isUnwanted(conversation) : !!isBlocked;
  };
  const summaries = async (isRequest: boolean): Promise<ConversationSummary[]> => {
    const people = requests.people();
    const all = await Promise.all(
      [...conversations.values()].map(async (conversation) => {
        const transport = transportOf(conversation.transport);
        return summarize({
          conversation,
          level: transport?.level ?? 'public',
          hasThreads: !!transport?.capabilities.threads,
          messages: shown(conversation.id),
          isBlocked: blocked.isWith(conversation),
          settings: await requests.settings(conversation.id, people),
          pubkey,
        });
      })
    );
    return sortSummaries(all.filter((summary) => isIn(isRequest, summary)));
  };
  return { list: () => summaries(false), requests: () => summaries(true) };
}
