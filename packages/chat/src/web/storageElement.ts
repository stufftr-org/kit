/**
 * <str-chat-storage>: what a chat's members share beside the messages, in the chat's details: the
 * storage's code (the same for every member), its size, and the relays that pass it on. Parts:
 * `error`, `hint`.
 */

import { refusedBy, type StorageDetails } from '@stufftr/local';
import { storageDetailsStyles, storageDetailsView } from '@stufftr/local/web/storage-details';
import { StrElement, strStyles } from '@stufftr/ui/web';
import { css, html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { type GroupStorage, groupStorage } from '../browser/groupStorage';
import type { Chat } from '../chat';
import { type ChatMessages, DEFAULT_CHAT_MESSAGES } from '../chatMessages';

@customElement('str-chat-storage')
export class StrChatStorage extends StrElement {
  static override styles = [
    ...strStyles,
    storageDetailsStyles,
    css`
      p {
        margin: 0 0 var(--str-space-3);
        color: var(--str-color-on-surface-variant);
      }
      p.note {
        margin-top: var(--str-space-4);
      }
    `,
  ];

  @property({ attribute: false }) chat?: Chat;
  @property() conversation = '';
  @property({ attribute: false }) messages: ChatMessages = DEFAULT_CHAT_MESSAGES;

  @state() _status: 'opening' | 'open' = 'opening';
  @state() _details?: StorageDetails;
  @state() _error = '';
  _storage?: GroupStorage;
  /** Counts the openings: one another conversation or leaving the page overtook stops */
  _opens = 0;

  /** The details give it its chat before they show it */
  override connectedCallback(): void {
    super.connectedCallback();
    void this._open();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this._close();
  }

  _close(): void {
    this._opens += 1;
    this._storage?.stop();
    this._storage = undefined;
  }

  async _open(): Promise<void> {
    this._close();
    const { chat, conversation, _opens: opening } = this;
    if (!chat || !conversation) return;
    this._status = 'opening';
    this._error = '';
    try {
      const storage = await groupStorage(chat, conversation);
      if (opening !== this._opens) {
        storage?.stop();
        return;
      }
      this._storage = storage;
      storage?.onChange(() => void this._load());
    } catch (error) {
      this._fail(error);
    }
    await this._load();
  }

  _fail(error: unknown): void {
    this._error = this.messages.failed(error instanceof Error ? error.message : String(error));
  }

  async _load(): Promise<void> {
    const { _opens: opening } = this;
    try {
      const details = await this._storage?.details();
      if (opening !== this._opens) return;
      this._details = details;
    } catch (error) {
      if (opening === this._opens) this._fail(error);
    }
    this._status = 'open';
  }

  override render() {
    const { messages: m, _details: details, _error: error } = this;
    if (error)
      return html`<div class="str-message str-error" part="error" role="alert">${error}</div>`;
    if (this._status === 'opening') return html`<p role="status">${m.sharedStorageOpening}</p>`;
    if (!details) return html`<p>${m.sharedStorageNone}</p>`;
    const refused = refusedBy(details);
    return html`${
      refused
        ? html`<div class="str-message str-error" part="error" role="alert">
              ${m.sharedStorageRefused(refused === 'full')}
            </div>`
        : nothing
    }
      <p>${m.sharedStorageAbout}</p>
      ${storageDetailsView(details, m.storageDetails)}
      <p class="note" part="hint">${m.sharedStorageKeys}</p>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-chat-storage': StrChatStorage;
  }
}
