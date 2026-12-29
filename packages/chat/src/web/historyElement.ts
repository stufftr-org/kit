/**
 * <str-chat-history>: where a conversation's data is kept: an admin's choice of a history the group
 * shares, and the user's own of each sort of it (`<str-store-settings>`). Parts: `button`, `error`,
 * and those of the settings.
 */

import '@stufftr/local/web/storeSettings';
import { strExportParts } from '@stufftr/ui';
import { StrElement, strStyles } from '@stufftr/ui/web';
import { css, html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { historyOf } from '../browser/history';
import type { Chat } from '../chat';
import { type ChatMessages, DEFAULT_CHAT_MESSAGES } from '../chatMessages';
import { chatRef } from '../chatStores';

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
    return html`${this._renderShared()}
      <str-store-settings
        no-heading
        exportparts=${strExportParts}
        .of=${chatRef('messages', this.conversation).path}
      ></str-store-settings>
      ${
        this._error
          ? html`<div class="str-message str-error" part="error" role="alert">${this._error}</div>`
          : nothing
      }`;
  }

  /** The history the group shares, where its messages can be read once */
  _renderShared() {
    const m = this.messages;
    const shared = historyOf(this.chat?.pubkey ?? '')?.shared(this.conversation);
    if (!shared) return nothing;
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
      }`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-chat-history': StrChatHistory;
  }
}
