/**
 * <str-chat-forward>: the chats a message can be forwarded to. Fires `close` once it's sent.
 * Parts: `card`, `error`, `input`.
 */

import { StrElement, strStyles } from '@stufftr/ui/web';
import { html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { forwardMessage } from '../browser/forward';
import type { Chat, ConversationSummary } from '../chat';
import { matchesSearch } from '../listFilter';
import { conversationName, conversationPicture } from '../people';
import { isAtLeast } from '../security';
import type { TimelineEntry } from '../timeline';
import type { SecurityLevel } from '../types';
import { type ChatMessages, DEFAULT_CHAT_MESSAGES } from './chatMessages';
import { avatar } from './parts';

@customElement('str-chat-forward')
export class StrChatForward extends StrElement {
  static override styles = [...strStyles];

  @property({ attribute: false }) chat?: Chat;
  @property({ attribute: false }) entry?: TimelineEntry;
  /** Multiple messages to forward in order (#549) */
  @property({ attribute: false }) entries?: readonly TimelineEntry[];
  /** How well the message's own chat protects it */
  @property({ attribute: false }) level: SecurityLevel = 'public';
  @property({ attribute: false }) messages: ChatMessages = DEFAULT_CHAT_MESSAGES;

  @state() _list: readonly ConversationSummary[] = [];
  @state() _query = '';
  @state() _busy = false;
  @state() _error = '';

  override async firstUpdated(): Promise<void> {
    this._list = (await this.chat?.list()) ?? [];
  }

  async _forward({ conversation, level }: ConversationSummary): Promise<void> {
    const { chat, entry, entries, messages: m } = this;
    const list = entries?.length ? entries : entry ? [entry] : [];
    if (!chat || list.length === 0) return;
    if (!isAtLeast(level, this.level) && !confirm(m.forwardLess)) return;
    this._busy = true;
    this._error = '';
    for (const item of list) {
      const sent = await forwardMessage(chat, item.message, conversation.id, item.text);
      if (!sent.success) {
        this._busy = false;
        this._error = m.failed(sent.error.message);
        return;
      }
    }
    this._busy = false;
    this.dispatchEvent(new Event('close'));
  }

  override render() {
    const { chat, messages: m } = this;
    if (!chat) return nothing;
    const names = chat.nicknames();
    const shown = this._list.filter((s) => matchesSearch(s, this._query, chat.pubkey, names));
    return html`<input
        class="str-input"
        part="input"
        type="search"
        aria-label=${m.search}
        placeholder=${m.search}
        @input=${(e: Event) => {
          this._query = (e.target as HTMLInputElement).value;
        }}
      />
      ${this._error ? html`<div class="str-message str-error" part="error" role="alert">${this._error}</div>` : nothing}
      ${shown.map((summary) => {
        const { conversation, level, settings } = summary;
        const name = conversationName(conversation, chat.pubkey, m.you, {
          title: settings.title,
          nicknames: names,
        });
        return html`<button
          type="button"
          class="str-list-item"
          part="card"
          aria-label=${m.forwardTo(name)}
          ?disabled=${this._busy}
          @click=${() => void this._forward(summary)}
        >
          ${avatar(name, conversationPicture(conversation, chat.pubkey))}
          <span>${name}<br /><span class="str-hint">${m.levels[level]}</span></span>
        </button>`;
      })}`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-chat-forward': StrChatForward;
  }
}
