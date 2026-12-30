/** Chats one tab at a time can use (Marmot): says when another tab has them, and takes over */

import { html, nothing } from 'lit';
import type { Chat } from '../chat';
import type { ChatMessages } from '../chatMessages';
import type { TransportId } from '../types';

/** Where these chats can't be used in this tab now: why, with what helps */
export function tabNotice(chat: Chat, transport: TransportId, m: ChatMessages) {
  const tab = chat.tab(transport);
  const now = tab?.state();
  if (!tab || !now || now.state === 'here' || now.state === 'starting') return nothing;
  const isFailed = now.state === 'failed';
  return html`<div class="notice str-message ${isFailed ? 'str-error' : 'str-info'}" role="status">
    <p>${isFailed ? m.tabFailed(now.reason) : m.tabElsewhere}</p>
    <div class="str-toolbar">
      <button
        type="button"
        class="str-button str-tonal str-small"
        part="button"
        @click=${() => tab.takeOver()}
      >
        ${isFailed ? m.tabRetry : m.tabHere}
      </button>
    </div>
  </div>`;
}

/** One for each of the user's kinds of chats that has it */
export const tabNotices = (chat: Chat, m: ChatMessages) =>
  chat.transports.map(({ id }) => tabNotice(chat, id, m));
