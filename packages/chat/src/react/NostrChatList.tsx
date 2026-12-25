import { createElement } from 'react';
import '../web/listElement'; // Register <str-chat-list>
import type { Chat } from '../chat';
import type { ChatMessages } from '../chatMessages';
import type { ChatFilter } from '../listFilter';
import type { Conversation } from '../types';
import type { NostrChatList as NostrChatListElement } from '../web/listElement';
import { useElement } from './useElement';

export interface NostrChatListProps {
  chat?: Chat;
  selected?: string;
  filter?: string | ChatFilter;
  create?: string;
  theme?: string;
  messages?: Partial<ChatMessages>;
  onSelect?: (conversation: Conversation) => void;
  className?: string;
}

export function NostrChatList({ onSelect, className, ...properties }: NostrChatListProps) {
  const ref = useElement<NostrChatListElement>(properties, { 'chat-select': onSelect });
  return createElement('str-chat-list', { ref, class: className });
}
