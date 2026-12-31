/**
 * <str-chat-lazy>: a message's rich view (a map of a location, a manifest's view of its data),
 * with the message's text until it's loaded: at once with `auto`, else when the user asks, as it
 * may load things from elsewhere. Parts: `button`.
 */

import { StrElement, strStyles } from '@stufftr/ui/web';
import { css, html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { type ChatMessages, DEFAULT_CHAT_MESSAGES } from '../chatMessages';

@customElement('str-chat-lazy')
export class StrChatLazy extends StrElement {
  static override styles = [
    ...strStyles,
    css`
      /* A line per value, as other apps show it */
      .text {
        white-space: pre-line;
      }
    `,
  ];

  /** Makes the view; undefined when there is none */
  @property({ attribute: false }) load?: () => Promise<HTMLElement | undefined>;
  @property() text = '';
  /** Shown above the view */
  @property() heading = '';
  /** What the button says it shows */
  @property() what = '';
  @property({ type: Boolean }) auto = false;
  @property({ attribute: false }) messages: ChatMessages = DEFAULT_CHAT_MESSAGES;

  @state() _view?: HTMLElement;
  @state() _asked = false;

  override updated(): void {
    if (this.auto && !this._asked) void this._load();
  }

  async _load(): Promise<void> {
    this._asked = true;
    this._view = await this.load?.().catch(() => undefined);
  }

  override render() {
    if (this._view) {
      return html`${this.heading ? html`<div class="str-label">${this.heading}</div>` : nothing}
        ${this._view}`;
    }
    if (this._asked) return html`<div class="text">${this.text}</div>`;
    return html`<div class="text">${this.text}</div>
      <button
        type="button"
        class="str-button str-tonal str-small"
        part="button"
        title=${this.messages.loadHint}
        @click=${() => void this._load()}
      >
        ${this.messages.load(this.what)}
      </button>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-chat-lazy': StrChatLazy;
  }
}
