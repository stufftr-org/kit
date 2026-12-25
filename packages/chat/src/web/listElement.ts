/**
 * <str-chat-list>: the user's chats over every transport, in one list. Choosing one fires
 * `chat-select` with its conversation, then `chat-thread` when it was a thread in it; `selected` and
 * `selected-thread` mark the open one. It is an app's menu (`<str-app-nav>`) in its flat form, with
 * the chats as its only page. See the README.
 */

import { strExportParts } from '@stufftr/ui';
import { strStyles } from '@stufftr/ui/web';
import '@stufftr/web/app-nav';
import type { NavPage } from '@stufftr/web/app-nav';
import { html } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import type { ChatFilter } from '../listFilter';
import type { SecurityLevel } from '../types';
import '../menu';
import { ChatElement } from './chatBase';
import { listStyles } from './listStyles';
import './newElement';
import './noticesElement';
import './rowsElement';

/** Its one page's id */
const PAGE = 'chats';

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

  @state() _starting = false;

  override render() {
    const { _chat: chat, _m: m } = this;
    if (!chat) return this._signIn();
    const page: NavPage = { id: PAGE, label: m.chats, entries: ['str-chat-list'] };
    return html`<str-app-nav
      flat
      exportparts=${strExportParts}
      .pages=${[page]}
      .selected=${{ page: PAGE, item: this.selected ?? '' }}
      .messages=${{ label: m.chats, search: m.search }}
      .entryProps=${{
        'str-chat-list': {
          chat,
          messages: this.messages,
          selectedThread: this.selectedThread,
          filter: this.filter,
          create: this.create,
          minSecurity: this.minSecurity,
          allowDowngrade: this.allowDowngrade,
          starting: this._starting,
        },
      }}
      @chat-starting=${(e: CustomEvent<boolean>) => {
        this._starting = e.detail;
      }}
      @str-menu-open=${(e: Event) => e.stopPropagation()}
    >
      <slot name="start" slot="start"></slot>
      <slot name="end" slot="end"></slot>
    </str-app-nav>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-chat-list': NostrChatList;
  }
}
