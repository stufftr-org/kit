/** The user picked a chat: what the list, its rows and "New chat" tell the page */

import type { Chat } from '../chat';
import type { Conversation } from '../types';

/** Marks it read; fires `chat-select`, then `chat-thread` when it was a thread in it */
export function selectChat(
  host: HTMLElement,
  chat: Chat | undefined,
  conversation: Conversation,
  thread?: string
): void {
  void chat?.markRead(conversation.id, thread);
  host.dispatchEvent(
    new CustomEvent('chat-select', { detail: conversation, bubbles: true, composed: true })
  );
  if (!thread) return;
  host.dispatchEvent(
    new CustomEvent('chat-thread', { detail: thread, bubbles: true, composed: true })
  );
}
