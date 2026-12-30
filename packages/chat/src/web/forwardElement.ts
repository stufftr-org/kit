/**
 * <str-chat-forward>: the chats a message can be forwarded to; a chat that protects less than the
 * message's own asks first. Fires `close` once it's sent. With `pick`, only chooses one: fires
 * `chat-pick` with its id. Parts: `card`, `error`, `input`.
 */

import { avatar, StrElement, strStyles } from '@stufftr/ui/web';
import '@stufftr/ui/web/confirm-dialog';
import { html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { forwardMessages } from '../browser/forward';
import type { Chat } from '../chat';
import { type ChatMessages, DEFAULT_CHAT_MESSAGES } from '../chatMessages';
import { matchesSearch } from '../listFilter';
import { conversationName, conversationPicture } from '../people';
import { isAtLeast } from '../security';
import type { ConversationSummary } from '../summary';
import type { TimelineEntry } from '../timeline';
import type { SecurityLevel } from '../types';

@customElement('str-chat-forward')
export class StrChatForward extends StrElement {
  static override styles = [...strStyles];

  @property({ attribute: false }) chat?: Chat;
  @property({ attribute: false }) entry?: TimelineEntry;
  /** Multiple messages to forward in order (#549) */
  @property({ attribute: false }) entries?: readonly TimelineEntry[];
  /** Only choosing a chat: nothing is forwarded */
  @property({ type: Boolean }) pick = false;
  /** How well the message's own chat protects it */
  @property({ attribute: false }) level: SecurityLevel = 'public';
  @property({ attribute: false }) messages: ChatMessages = DEFAULT_CHAT_MESSAGES;

  @state() _list: readonly ConversationSummary[] = [];
  @state() _query = '';
  @state() _busy = false;
  @state() _error = '';
  /** The less secure chat the user is asked about */
  @state() _asking?: ConversationSummary;

  override async firstUpdated(): Promise<void> {
    this._list = ((await this.chat?.list()) ?? []).filter((s) => !s.isBlocked);
  }

  /** Messages already forwarded, by the chat they went to: trying again sends only the rest */
  _sent = new Map<string, ReadonlySet<string>>();

  /** Forwards to `summary`'s chat; one that protects less asks first */
  _choose(summary: ConversationSummary): void {
    if (this.pick)
      this.dispatchEvent(new CustomEvent('chat-pick', { detail: summary.conversation.id }));
    else if (isAtLeast(summary.level, this.level)) void this._forward(summary);
    else this._asking = summary;
  }

  _answer(yes: boolean): void {
    const summary = this._asking;
    this._asking = undefined;
    if (yes && summary) void this._forward(summary);
  }

  async _forward({ conversation }: ConversationSummary): Promise<void> {
    const { chat, entry, entries, messages: m } = this;
    const list = entries?.length ? entries : entry ? [entry] : [];
    if (!chat || list.length === 0) return;
    this._busy = true;
    this._error = '';
    const { sent, result } = await forwardMessages(
      chat,
      list,
      conversation.id,
      this._sent.get(conversation.id)
    );
    this._busy = false;
    if (result.success) {
      this.dispatchEvent(new Event('close'));
      return;
    }
    this._sent.set(conversation.id, sent);
    this._error =
      sent.size > 0
        ? m.forwardedSome(sent.size, list.length, result.error.message)
        : m.failed(result.error.message);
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
          aria-label=${this.pick ? name : m.forwardTo(name)}
          ?disabled=${this._busy}
          @click=${() => this._choose(summary)}
        >
          ${avatar(name, conversationPicture(conversation, chat.pubkey))}
          <span>${name}<br /><span class="str-hint">${m.levels[level]}</span></span>
        </button>`;
      })}
      ${
        this._asking
          ? html`<str-confirm-dialog
              open
              message=${m.forwardLess}
              confirm-label=${m.forward}
              cancel-label=${m.cancel}
              @str-confirm=${() => this._answer(true)}
              @str-cancel=${() => this._answer(false)}
            ></str-confirm-dialog>`
          : nothing
      }`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-chat-forward': StrChatForward;
  }
}
