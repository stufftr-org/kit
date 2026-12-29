/**
 * <str-chat-search>: finds messages of a conversation by their text. Choosing one fires `chat-jump`
 * with its id. Parts: `card`, `input`.
 */

import { clock, dayName } from '@stufftr/core/helpers/dayTime';
import { StrElement, strStyles } from '@stufftr/ui/web';
import { html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import type { Chat } from '../chat';
import { type ChatMessages, DEFAULT_CHAT_MESSAGES } from '../chatMessages';
import { nameOf } from '../people';
import { searchTimeline, timeline } from '../timeline';

@customElement('str-chat-search')
export class StrChatSearch extends StrElement {
  static override styles = [...strStyles];

  @property({ attribute: false }) chat?: Chat;
  @property() conversation = '';
  @property({ attribute: false }) messages: ChatMessages = DEFAULT_CHAT_MESSAGES;

  @state() _query = '';

  override render() {
    const { chat, messages: m, _query: query } = this;
    if (!chat) return nothing;
    const found = searchTimeline(
      timeline(chat.messages(this.conversation), chat.pubkey, { all: true }),
      query
    );
    return html`<input
        class="str-input"
        part="input"
        type="search"
        autofocus
        aria-label=${m.searchChat}
        placeholder=${m.searchChat}
        @input=${(e: Event) => {
          this._query = (e.target as HTMLInputElement).value;
        }}
      />
      ${found.map(
        ({ message, text }) =>
          html`<button
            type="button"
            class="str-list-item"
            part="card"
            @click=${() => this.dispatchEvent(new CustomEvent('chat-jump', { detail: message.id }))}
          >
            <span
              ><span class="str-hint"
                >${nameOf(message.pubkey)} · ${dayName(message.created_at, m)}
                ${clock(message.created_at)}</span
              ><br />${text.slice(0, 200)}</span
            >
          </button>`
      )}
      ${query.trim() && found.length === 0 ? html`<div class="str-empty">${m.nothingFound}</div>` : nothing}`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-chat-search': StrChatSearch;
  }
}
