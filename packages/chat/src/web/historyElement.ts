/**
 * <str-chat-history>: where a conversation's messages are kept, and an admin's choice of a shared
 * history. Parts: `button`, `error`.
 */

import { StrElement, strStyles } from '@stufftr/ui/web';
import { css, html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { historyOf } from '../browser/history';
import type { Chat } from '../chat';
import { type ChatMessages, DEFAULT_CHAT_MESSAGES } from '../chatMessages';

@customElement('str-chat-history')
export class StrChatHistory extends StrElement {
  static override styles = [
    ...strStyles,
    css`
      p {
        margin: 0 0 var(--str-space-3);
      }
    `,
  ];

  @property({ attribute: false }) chat?: Chat;
  @property() conversation = '';
  @property({ attribute: false }) messages: ChatMessages = DEFAULT_CHAT_MESSAGES;

  @state() _error = '';
  @state() _busy = false;
  _stop?: () => void;

  override willUpdate(changed: Map<string, unknown>): void {
    if (!changed.has('chat')) return;
    this._stop?.();
    this._stop = this.chat?.subscribe(() => this.requestUpdate());
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this._stop?.();
  }

  async _share(on: boolean): Promise<void> {
    this._busy = true;
    const changed = await historyOf(this.chat?.pubkey ?? '')?.setShared(this.conversation, on);
    this._busy = false;
    this._error = changed && !changed.success ? this.messages.failed(changed.error.message) : '';
  }

  override render() {
    const m = this.messages;
    const history = historyOf(this.chat?.pubkey ?? '');
    const shared = history?.shared(this.conversation);
    if (!history || !shared) return nothing;
    const isOn = shared.since !== undefined;
    return html`<p>${isOn ? m.historyShared : m.historyNotShared}</p>
      ${
        shared.canChange
          ? html`<p>
              <button
                type="button"
                class="str-button str-tonal"
                part="button"
                ?disabled=${this._busy}
                @click=${() => void this._share(!isOn)}
              >
                ${isOn ? m.historyStop : m.historyShare}
              </button>
            </p>`
          : html`<p class="str-hint">${m.historyAdmins}</p>`
      }
      <p>${history.isOwn() ? m.historyOwn : m.historyDevice}</p>
      ${
        this._error
          ? html`<div class="str-message str-error" part="error" role="alert">${this._error}</div>`
          : nothing
      }`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-chat-history': StrChatHistory;
  }
}
