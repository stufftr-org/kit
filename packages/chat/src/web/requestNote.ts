/** In the input's place while a chat is a request: who wants to chat, with Accept and Decline */

import { html } from 'lit';
import { nameOf } from '../people';
import type { Conversation } from '../types';
import type { NostrChat } from './chatElement';
import { tellOpen } from './threadView';

async function answer(element: NostrChat, id: string, accepts: boolean): Promise<void> {
  const chat = element._chat;
  if (!chat || element._switching) return;
  element._switching = true;
  element._notice = '';
  const done = await (accepts ? chat.accept(id) : chat.decline(id));
  element._switching = false;
  element._report(done);
  if (accepts || !done.success || element._open?.id !== id) return;
  element._opened = { type: 'none' };
  element.dispatchEvent(new CustomEvent('chat-left', { detail: { id } }));
  tellOpen(element, '');
}

export function requestNote(element: NostrChat, conversation: Conversation) {
  const { _chat: chat, _m: m, _switching: isBusy } = element;
  const { id, invitedBy } = conversation;
  const from = invitedBy ?? chat?.messages(id)[0]?.pubkey ?? '';
  const name = nameOf(from, chat?.nicknames());
  const button = (label: string, look: string, accepts: boolean) =>
    html`<button
      type="button"
      class="str-button ${look} str-small"
      part="button"
      ?disabled=${isBusy}
      @click=${() => void answer(element, id, accepts)}
    >
      ${label}
    </button>`;
  return html`<div class="notice str-message str-info" role="status">
    <p>${invitedBy ? m.invitesYou(name) : m.writesFirst(name)} ${m.requestHint}</p>
    <div class="str-toolbar">
      ${button(m.accept, 'str-filled', true)} ${button(m.decline, 'str-text', false)}
    </div>
  </div>`;
}
