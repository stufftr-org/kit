/**
 * <str-chat-list>: the user's chats over every transport, in one list. Choosing one fires
 * `chat-select` with its conversation, then `chat-thread` when it was a thread in it; `selected` and
 * `selected-thread` mark the open one. It is put together from `<str-chat-new>`,
 * `<str-chat-notices>` and `<str-chat-rows>`, which an app can also place itself. See the README.
 */

import { strExportParts } from '@stufftr/ui';
import { strStyles } from '@stufftr/ui/web';
import { html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import type { ChatFilter } from '../listFilter';
import type { SecurityLevel } from '../types';
import { ChatElement } from './chatBase';
import { listStyles } from './listStyles';
import './newElement';
import './noticesElement';
import './rowsElement';

@customElement('str-chat-list')
export class NostrChatList extends ChatElement {
  static override styles = [...strStyles, listStyles];

  /** The open conversation's id */
  @property() selected?: string;
  /** The open thread: its first message's id */
  @property({ attribute: 'selected-thread' }) selectedThread?: string;
  /** `nip17,unread`, or an object (`ChatFilter`) */
  @property() filter: string | ChatFilter = '';
  /** What can be started: `none`, or some of `dm,group,channel,community` */
  @property() create = 'dm,group,community';
  /** A link, channel or group less secure than this isn't opened, nor offered in a chat's details */
  @property({ attribute: 'min-security' }) minSecurity: SecurityLevel = 'public';
  /** Whether a chat may be continued over a less secure transport in its details */
  @property({ attribute: 'allow-downgrade', converter: (value) => value !== 'false' })
  allowDowngrade = true;

  @state() _query = '';
  @state() _starting = false;

  override render() {
    const { _chat: chat, _m: m } = this;
    if (!chat) return this._signIn();
    return html`<div class="top" part="header">
        <slot name="start"></slot>
        <h2>${m.chats}</h2>
        <str-chat-new
          exportparts=${strExportParts}
          .chat=${chat}
          .messages=${this.messages}
          .create=${this.create}
          .minSecurity=${this.minSecurity}
          @chat-starting=${(e: CustomEvent<boolean>) => {
            this._starting = e.detail;
          }}
        ></str-chat-new>
        <slot name="end"></slot>
      </div>
      <div class="search">
        <input
          class="str-input"
          part="input"
          type="search"
          aria-label=${m.search}
          placeholder=${m.search}
          .value=${this._query}
          @input=${(e: Event) => {
            this._query = (e.target as HTMLInputElement).value;
          }}
        />
      </div>
      <str-chat-notices
        exportparts=${strExportParts}
        .chat=${chat}
        .messages=${this.messages}
      ></str-chat-notices>
      ${
        this._starting
          ? html`<div class="str-message str-info" role="status">${m.starting}</div>`
          : nothing
      }
      <str-chat-rows
        class="rows"
        part="content"
        exportparts=${strExportParts}
        .chat=${chat}
        .messages=${this.messages}
        .selected=${this.selected}
        .selectedThread=${this.selectedThread}
        .filter=${this.filter}
        .query=${this._query}
        .create=${this.create}
        .minSecurity=${this.minSecurity}
        .allowDowngrade=${this.allowDowngrade}
      ></str-chat-rows>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-chat-list': NostrChatList;
  }
}
