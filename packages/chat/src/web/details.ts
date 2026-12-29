/** Showing "Details" (`<str-chat-details>`) from the open chat and from the list */

import { html, nothing } from 'lit';
import type { Chat } from '../chat';
import type { ChatPanel } from '../panels';
import type { TimelineEntry } from '../timeline';
import type { Conversation, SecurityLevel } from '../types';
import type { ChatElement } from './chatBase';

/** What the details are of */
export interface DetailsTarget {
  panel: ChatPanel;
  /** The conversation's id; of a community, one of its channels */
  conversation: string;
  /** `chat:message` */
  entry?: TimelineEntry;
  /** Opened at one of its items, e.g. `search` */
  item?: string;
  /** `chat:person` */
  person?: string;
}

export interface DetailsHost extends ChatElement {
  _details?: DetailsTarget;
  minSecurity: SecurityLevel;
  allowDowngrade: boolean;
}

export const showDetails = (host: DetailsHost, target: DetailsTarget): void =>
  void import('./detailsElement').then(() => {
    host._details = target;
  });

export const detailsView = (
  host: DetailsHost,
  chat: Chat,
  on: {
    open: (conversation: Conversation) => void;
    left: (conversation: Conversation) => void;
    /** Goes to a message of the conversation */
    jump: (conversation: Conversation, message: string) => void;
  }
) => {
  const target = host._details;
  if (!target) return nothing;
  const run = (id: string, then: (conversation: Conversation) => void) => {
    const conversation = chat.conversation(id);
    if (conversation) then(conversation);
  };
  return html`<str-chat-details
    exportparts="dialog, header, button, card, avatar, badge, input"
    .chat=${chat}
    .messages=${host._m}
    .target=${target}
    .minSecurity=${host.minSecurity}
    .allowDowngrade=${host.allowDowngrade}
    @close=${() => {
      host._details = undefined;
    }}
    @chat-open-id=${(e: CustomEvent<string>) => run(e.detail, on.open)}
    @chat-jump=${(e: CustomEvent<string>) =>
      run(target.conversation, (conversation) => on.jump(conversation, e.detail))}
    @chat-left=${(e: CustomEvent<Conversation>) => on.left(e.detail)}
  ></str-chat-details>`;
};
