import { createElement } from 'react';
import '../web/panelElement'; // Register <str-chat-panel>
import type { Chat } from '../chat';
import type { ChatForm } from '../chatForm';
import type { ChatFilter } from '../listFilter';
import type { SecurityLevel } from '../types';
import type { ChatMessages } from '../web/chatMessages';
import type { NostrChatPanel as NostrChatPanelElement } from '../web/panelElement';
import { useElement } from './useElement';

export interface NostrChatPanelProps {
  chat?: Chat;
  conversation?: string;
  /** The open thread: its first message's id */
  thread?: string;
  layout?: 'split' | 'stacked' | 'auto';
  filter?: string | ChatFilter;
  create?: string;
  plugins?: string;
  /** The input's form (`ChatForm`): JSON, a manifest's `30078:` address, or the object */
  input?: string | ChatForm;
  /** Which plugins' views show in messages; `*` for all */
  viewPlugins?: string;
  mode?: 'read' | 'write' | 'read-write';
  minSecurity?: SecurityLevel;
  allowDowngrade?: boolean;
  theme?: string;
  messages?: Partial<ChatMessages>;
  className?: string;
}

export function NostrChatPanel({ className, ...properties }: NostrChatPanelProps) {
  const ref = useElement<NostrChatPanelElement>(properties);
  return createElement('str-chat-panel', { ref, class: className });
}
