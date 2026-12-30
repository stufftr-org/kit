/**
 * <str-ask-to-join>: on a public page, asks the admins of a group to be added to it (#803):
 * `admins` (npubs or hex, separated by commas), `group` (its name for readers), `list` (the page's
 * public list of people). Nothing is sent before the reader saw the message and pressed Send.
 * Parts: `button`, `content`, `error`.
 */

import { strStyles } from '@stufftr/ui/web';
import { css, html, nothing, type TemplateResult } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import type { Chat } from '../chat';
import {
  askToJoin,
  type JoinRequest,
  type JoinState,
  joinRequest,
  joinStateOf,
} from '../joinRequests';
import { pubkeysFromText } from '../openConversation';
import { nameOf } from '../people';
import { ChatElement } from './chatBase';

/** The page without what follows `?` and `#`, which may be the reader's own (an open chat, a token) */
const pageAddress = (): string => `${location.origin}${location.pathname}`;

@customElement('str-ask-to-join')
export class StrAskToJoin extends ChatElement {
  static override styles = [
    ...strStyles,
    css`
      :host {
        display: block;
      }
      p {
        margin: 0 0 var(--str-space-2);
      }
      blockquote {
        margin: 0 0 var(--str-space-3);
        padding: var(--str-space-2) var(--str-space-3);
        border-inline-start: 3px solid var(--str-color-outline-variant);
        white-space: pre-line;
        overflow-wrap: anywhere;
      }
    `,
  ];

  @property() admins = '';
  @property() group = '';
  @property() list = '';

  /** What Send sends, while it is shown */
  @state() _draft?: { request: JoinRequest; text: string };
  @state() _state?: JoinState;
  @state() _busy = false;
  @state() _error = '';

  get _admins(): string[] {
    return pubkeysFromText(this.admins) ?? [];
  }

  override _started(): void {
    this._draft = undefined;
    this._state = undefined;
    this._error = '';
    void this._readState();
  }

  override _changed = () => void this._readState();

  async _readState(): Promise<void> {
    const chat = this._chat;
    const found = chat && (await joinStateOf(chat, this._admins, this.group));
    if (chat === this._chat) this._state = found;
  }

  /** Makes sure that the reader can be added, then shows what would be sent */
  async _prepare(chat: Chat): Promise<void> {
    const m = this._m;
    this._busy = true;
    this._error = '';
    const ready = await chat.canBeAdded();
    this._busy = false;
    if (chat !== this._chat) return;
    const group = this.group.trim();
    const page = pageAddress();
    const list = this.list.trim();
    const text = m.askText(group, page) + (ready ? '' : `\n\n${m.askNotReady}`);
    this._draft = { request: { group, page, ...(list ? { list } : {}), ready }, text };
  }

  async _send(chat: Chat): Promise<void> {
    const draft = this._draft;
    if (!draft || this._busy) return;
    this._busy = true;
    const sent = await askToJoin(chat, this._admins, joinRequest(draft.request, draft.text));
    this._busy = false;
    if (chat !== this._chat) return;
    this._error = sent.success ? '' : this._m.failed(sent.error.message);
    if (sent.success) this._draft = undefined;
    await this._readState();
  }

  override render() {
    const { _chat: chat, _m: m, group } = this;
    if (!group.trim() || this._admins.length === 0)
      return html`<p class="str-hint">${m.askMissing}</p>`;
    if (!chat) return html`<p class="str-hint">${this._ready ? m.askSignIn(group) : m.loading}</p>`;
    if (this._admins.includes(chat.pubkey))
      return html`<p class="str-hint">${m.askersComeHere}</p>`;
    return html`${this._draft ? this._preview(chat, this._draft.text) : this._ask(chat)}
    ${
      this._error
        ? html`<div class="str-message str-error" part="error" role="alert">${this._error}</div>`
        : nothing
    }`;
  }

  _ask(chat: Chat): TemplateResult {
    const { _m: m, _state: asked } = this;
    if (asked?.isAdded) return html`<p role="status">${m.askAccepted(this.group)}</p>`;
    const date = asked && new Date(asked.askedAt * 1000).toLocaleDateString();
    return html`${date ? html`<p role="status">${m.asked(date)}</p>` : nothing}
      <button
        type="button"
        class="str-button ${asked ? 'str-text' : 'str-filled'}"
        part="button"
        ?disabled=${this._busy}
        @click=${() => void this._prepare(chat)}
      >
        ${asked ? m.askAgain : m.askToJoin(this.group)}
      </button>`;
  }

  _preview(chat: Chat, text: string): TemplateResult {
    const m = this._m;
    return html`<p>${m.askPreview(this._admins.map((admin) => nameOf(admin)).join(', '))}</p>
      <blockquote part="content">${text}</blockquote>
      <div class="str-toolbar">
        <button
          type="button"
          class="str-button str-text"
          part="button"
          ?disabled=${this._busy}
          @click=${() => {
            this._draft = undefined;
            this._error = '';
          }}
        >
          ${m.cancel}
        </button>
        <button
          type="button"
          class="str-button str-filled"
          part="button primary"
          ?disabled=${this._busy}
          @click=${() => void this._send(chat)}
        >
          ${this._busy ? m.sending : m.send}
        </button>
      </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-ask-to-join': StrAskToJoin;
  }
}
