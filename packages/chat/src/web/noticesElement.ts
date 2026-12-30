/**
 * <str-chat-notices>: what the user's chats need of them: messages to unlock, sync to turn on or
 * unlock, and another device to add; and which communities they were removed from. Shows nothing when there's nothing to do. Part of
 * `<str-chat-list>`, also for an app's own menu. See the README.
 */

import { strStyles } from '@stufftr/ui/web';
import { html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import type { ChatListener } from '../chat';
import type { DeviceState, Result } from '../types';
import { ChatElement } from './chatBase';
import { deviceNotices } from './deviceNotices';
import { noticesStyles } from './listStyles';
import { tabNotices } from './tabNotice';
import './offers';
import './syncNotice';

@customElement('str-chat-notices')
export class StrChatNotices extends ChatElement {
  static override styles = [...strStyles, noticesStyles];

  /** A chat is being started (`chat-starting` of `<str-chat-new>`): the signer may ask */
  @property({ type: Boolean }) starting = false;

  @state() _hasChats = false;
  @state() _devices?: DeviceState;
  @state() _deviceError = '';

  override _started(): void {
    this._hasChats = false;
    this._devices = undefined;
    void this._load();
  }

  override _changed: ChatListener = () => void this._load();

  async _load(): Promise<void> {
    const chat = this._chat;
    const list = (await chat?.list()) ?? [];
    const devices = await chat?.devices?.state();
    if (chat !== this._chat) return;
    this._hasChats = list.length > 0;
    this._devices = devices;
    // How many messages are locked isn't state of this element
    this.requestUpdate();
  }

  async _device(action: () => Promise<Result<unknown>>): Promise<void> {
    this._deviceError = '';
    const result = await action().catch((e: unknown) => ({
      success: false as const,
      error: e instanceof Error ? e : new Error(String(e)),
    }));
    if (!result.success) this._deviceError = this._m.failed(result.error.message);
  }

  override render() {
    const { _chat: chat, _m: m } = this;
    if (!chat) return nothing;
    const locked = chat.locked();
    return html`${chat.removals.list().map(
      ({ community, title, isBanned }) =>
        html`<div class="top str-message str-info" role="status">
          <span class="text">${m.removedFrom(title, isBanned)}</span>
          <button
            type="button"
            class="str-button str-text str-small"
            part="button"
            @click=${() => chat.removals.dismiss(community)}
          >
            ${m.closeNotice}
          </button>
        </div>`
    )}
    ${
      locked > 0
        ? html`<div class="top str-message str-info">
              <span class="text">${m.locked(locked)}</span>
              <button
                type="button"
                class="str-button str-tonal str-small"
                part="button"
                @click=${() => void chat.unlock()}
              >
                ${m.unlock}
              </button>
            </div>`
        : nothing
    }
      ${tabNotices(chat, m)}
      <str-chat-sync .pubkey=${chat.pubkey} .messages=${m}></str-chat-sync>
      <str-chat-offers
        @chat-sync-show=${() => void this.renderRoot.querySelector('str-chat-sync')?.show()}
        .pubkey=${chat.pubkey}
        .hasChats=${this._hasChats}
        .messages=${m}
      ></str-chat-offers>
      ${
        this.starting
          ? html`<div class="str-message str-info" role="status">${m.starting}</div>`
          : nothing
      }
      ${
        chat.devices && this._devices
          ? deviceNotices({
              state: this._devices,
              devices: chat.devices,
              messages: m,
              error: this._deviceError,
              run: (action) => void this._device(action),
            })
          : nothing
      }`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-chat-notices': StrChatNotices;
  }
}
