import { createElement } from 'react';
import '../web/chatElement'; // Register <str-chat>
import type { Chat } from '../chat';
import type { ChatForm } from '../chatForm';
import type { Conversation, SecurityLevel } from '../types';
import type { NostrChat as NostrChatElement } from '../web/chatElement';
import type { ChatMessages } from '../web/chatMessages';
import { useElement } from './useElement';

export interface NostrChatProps {
  /** Default: the chat of whoever is signed in on the page */
  chat?: Chat;
  conversation?: string;
  /** The open thread: its first message's id */
  thread?: string;
  transport?: string;
  target?: string;
  /** Pubkeys or npubs, separated by commas */
  members?: string;
  relays?: string;
  plugins?: string;
  /** The input's form (`ChatForm`): JSON, a manifest's `30078:` address, or the object */
  input?: string | ChatForm;
  /** Which plugins' views show in messages; `*` for all */
  viewPlugins?: string;
  mode?: 'read' | 'write' | 'read-write';
  minSecurity?: SecurityLevel;
  allowDowngrade?: boolean;
  heading?: string;
  theme?: string;
  messages?: Partial<ChatMessages>;
  onOpen?: (conversation: Conversation) => void;
  onLeft?: (conversation: Conversation) => void;
  /** A thread was opened (its first message's id), or '' for the channel */
  onThread?: (thread: string) => void;
  className?: string;
}

export function NostrChat({ onOpen, onLeft, onThread, className, ...properties }: NostrChatProps) {
  const ref = useElement<NostrChatElement>(properties, {
    'chat-open': onOpen,
    'chat-left': onLeft,
    'chat-thread': onThread,
  });
  return createElement('str-chat', { ref, class: className });
}
