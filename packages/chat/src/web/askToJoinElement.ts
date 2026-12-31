/**
 * <str-ask-to-join>: on a public page, asks the admins of a group to be added to it (#803):
 * `admins` (npubs or hex, separated by commas), `group` (its name for readers), `list` (the page's
 * public list of people). Nothing is sent before the reader saw the message and pressed Send.
 * Who is in the group sees its chat there instead, and an admin without it can start it (#1058); the
 * page isn't told which group that is.
 * Parts: `button`, `content`, `error`.
 */

import { strStyles } from '@stufftr/ui/web';
import { css, html, nothing, type PropertyValues, type TemplateResult } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import type { Chat } from '../chat';
import {
  askToJoin,
  groupOfPage,
  groupTransport,
  type JoinRequest,
  type JoinState,
  joinRequest,
  joinStateOf,
  startGroupOfPage,
} from '../joinRequests';
import { pubkeysFromText } from '../openConversation';
import { nameOf } from '../people';
import { ChatElement } from './chatBase';
import './chatElement';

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
      str-chat {
        height: var(--str-pane-height, 80dvh);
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

  @property() admins?: string = '';
  @property() group = '';
  @property() list = '';

  /** What Send sends, while it is shown */
  @state() _draft?: { request: JoinRequest; text: string };
  @state() _state?: JoinState;
  /** The id of the reader's group this is */
  @state() _open?: string;
  /** Whether it was looked for */
  @state() _looked = false;
  /** The reader's other devices may have chats this one lacks */
  @state() _isNewDevice = false;
  @state() _busy = false;
  @state() _error = '';

  /** None while a manifest's value isn't known, e.g. who reads it before they are signed in */
  get _admins(): string[] {
    return pubkeysFromText(this.admins ?? '') ?? [];
  }

  override updated(changed: PropertyValues): void {
    if (this._chat && this._looked && (changed.has('group') || changed.has('admins')))
      this._started();
  }

  override _started(): void {
    this._draft = undefined;
    this._state = undefined;
    this._open = undefined;
    this._looked = false;
    this._isNewDevice = false;
    this._error = '';
    void this._readState();
  }

  override _changed = () => void this._readState();

  async _readState(): Promise<void> {
    const chat = this._chat;
    if (!chat) return;
    const { _admins: admins, group } = this;
    // The open one stays while the user has it, also when another one called so gets a message
    const shown = this._open ? chat.conversation(this._open) : undefined;
    const open = shown && !shown.closed ? shown : await groupOfPage(chat, admins, group);
    const state = open ? undefined : await joinStateOf(chat, admins, group);
    const isNew = !open && !!(await chat.devices?.state())?.isNew;
    if (chat !== this._chat || group !== this.group) return;
    this._open = open?.id;
    this._state = state;
    this._isNewDevice = isNew;
    this._looked = true;
  }

  async _start(chat: Chat): Promise<void> {
    if (this._busy) return;
    this._busy = true;
    this._error = '';
    const started = await startGroupOfPage(chat, this.group);
    this._busy = false;
    if (chat !== this._chat) return;
    this._error = started.success ? '' : this._m.failed(started.error.message);
    await this._readState();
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
    if (!this._looked) return html`<p class="str-hint">${m.loading}</p>`;
    if (this._open)
      return html`<str-chat
        .chat=${chat}
        .messages=${this.messages}
        .theme=${this.theme}
        .conversation=${this._open}
      ></str-chat>`;
    return html`${this._outside(chat)}
    ${
      this._error
        ? html`<div class="str-message str-error" part="error" role="alert">${this._error}</div>`
        : nothing
    }`;
  }

  /** What who isn't in the group sees */
  _outside(chat: Chat): TemplateResult {
    if (this._admins.includes(chat.pubkey)) return this._startView(chat);
    return this._draft ? this._preview(chat, this._draft.text) : this._ask(chat);
  }

  _startView(chat: Chat): TemplateResult {
    const m = this._m;
    return html`<p class="str-hint">${m.askersComeHere}</p>
      ${
        groupTransport(chat)
          ? html`${this._isNewDevice ? html`<p class="str-hint">${m.startGroupNewDevice}</p>` : nothing}
              <button
                type="button"
                class="str-button str-filled"
                part="button"
                ?disabled=${this._busy}
                @click=${() => void this._start(chat)}
              >
                ${m.startGroup(this.group)}
              </button>`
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
