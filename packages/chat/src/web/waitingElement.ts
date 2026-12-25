/** <str-chat-waiting>: the conversation's files that wait for a connection. Parts: `button`. */

import { StrElement, strStyles } from '@stufftr/ui/web';
import { css, html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { sendWaitingFiles, WAITING_FILES_EVENT, waitingFiles } from '../browser/waitingFiles';
import type { Chat } from '../chat';
import { type ChatMessages, DEFAULT_CHAT_MESSAGES } from '../chatMessages';

@customElement('str-chat-waiting')
export class StrChatWaiting extends StrElement {
  static override styles = [
    ...strStyles,
    css`
      :host {
        padding: 0 var(--str-space-3);
        color: var(--str-color-on-surface-variant);
        font-size: var(--str-text-sm);
      }
    `,
  ];

  @property({ attribute: false }) chat?: Chat;
  @property() conversation = '';
  @property({ attribute: false }) messages: ChatMessages = DEFAULT_CHAT_MESSAGES;

  @state() _count = 0;

  override connectedCallback(): void {
    super.connectedCallback();
    window.addEventListener(WAITING_FILES_EVENT, this._load);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    window.removeEventListener(WAITING_FILES_EVENT, this._load);
  }

  override updated(changed: Map<string, unknown>): void {
    if (changed.has('chat') || changed.has('conversation')) void this._load();
  }

  _load = async (): Promise<void> => {
    const { chat, conversation } = this;
    this._count = chat ? await waitingFiles(chat, conversation).catch(() => 0) : 0;
  };

  override render() {
    const { chat, messages: m } = this;
    return chat && this._count > 0
      ? html`<span>${m.waiting(this._count)}</span>
          <button
            type="button"
            class="str-button str-text str-small"
            part="button"
            @click=${() => void sendWaitingFiles(chat, true)}
          >
            ${m.sendNow}
          </button>`
      : nothing;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-chat-waiting': StrChatWaiting;
  }
}
