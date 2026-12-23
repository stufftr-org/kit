/** Which thread a message is in, read from its tags (NIP-22) */

import { tagValue } from '@stufftr/core/nostr/tags';
import type { ChatMessage, Rumor } from './types';

export const THREAD_KIND = 1111;

/** The first message's id of the thread this one is a reply in */
export const threadOf = (message: Pick<Rumor, 'kind' | 'tags'>): string | undefined =>
  message.kind === THREAD_KIND ? tagValue(message.tags, 'E') : undefined;

/** The thread replies among `messages`, by the thread they are in */
export function repliesByThread(messages: readonly ChatMessage[]): Map<string, ChatMessage[]> {
  const threads = new Map<string, ChatMessage[]>();
  for (const message of messages) {
    const root = threadOf(message);
    if (!root) continue;
    const replies = threads.get(root);
    if (replies) replies.push(message);
    else threads.set(root, [message]);
  }
  return threads;
}
