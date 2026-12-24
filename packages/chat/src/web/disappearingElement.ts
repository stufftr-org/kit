/**
 * <str-chat-disappearing>: how long a conversation's messages stay, and the user's choice where they
 * may change it. Parts: `error`.
 */

import { StrElement, strStyles } from '@stufftr/ui/web';
import { css, html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import type { Chat } from '../chat';
import { type ChatMessages, DEFAULT_CHAT_MESSAGES } from '../chatMessages';
import { DISAPPEAR_CHOICES, type Disappearing } from '../disappearing';

@customElement('str-chat-disappearing')
export class StrChatDisappearing extends StrElement {
  static override styles = [
    ...strStyles,
    css`
      p {
        margin: 0 0 var(--str-space-3);
      }
      fieldset {
        display: flex;
        flex-direction: column;
        gap: var(--str-space-2);
        margin: 0 0 var(--str-space-3);
        padding: 0;
        border: 0;
      }
      .option {
        display: flex;
        align-items: center;
        gap: var(--str-space-2);
      }
    `,
  ];

  @property({ attribute: false }) chat?: Chat;
  @property() conversation = '';
  @property({ attribute: false }) messages: ChatMessages = DEFAULT_CHAT_MESSAGES;

  @state() _state?: Disappearing;
  @state() _busy = false;
  @state() _error = '';

  override updated(changed: Map<string, unknown>): void {
    if (changed.has('chat') || changed.has('conversation')) void this._load();
  }

  async _load(): Promise<void> {
    this._state = await this.chat?.disappearing(this.conversation);
  }

  async _choose(seconds: number): Promise<void> {
    this._busy = true;
    this._error = '';
    const set = await this.chat?.setDisappearing(this.conversation, seconds);
    if (set && !set.success) this._error = this.messages.failed(set.error.message);
    await this._load();
    this._busy = false;
  }

  override render() {
    const { _state: state, messages: m, chat } = this;
    if (!state || !chat) return nothing;
    const { after = 0, scope, canChange } = state;
    const duration = m.duration(after);
    const isChat = scope === 'chat';
    const text = after
      ? isChat
        ? m.disappearChat(duration)
        : m.disappearOwn(duration)
      : isChat
        ? m.disappearOff
        : m.disappearOffOwn;
    const transport = chat.conversation(this.conversation)?.transport;
    const isPublic = chat.transports.find((t) => t.id === transport)?.level === 'public';
    return html`<p>${text}</p>
      ${
        canChange
          ? html`<fieldset ?disabled=${this._busy} aria-label=${m.disappearing}>
              ${DISAPPEAR_CHOICES.map(
                (seconds) =>
                  html`<label class="option"
                    ><input
                      type="radio"
                      name="after"
                      .checked=${seconds === after}
                      @change=${() => void this._choose(seconds)}
                    />${m.duration(seconds)}</label
                  >`
              )}
            </fieldset>`
          : html`<p class="str-hint">${m.historyAdmins}</p>`
      }
      <p class="str-hint">${isPublic ? m.disappearPublic : m.disappearKept}</p>
      ${this._error ? html`<div class="str-message str-error" part="error" role="alert">${this._error}</div>` : nothing}`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-chat-disappearing': StrChatDisappearing;
  }
}
