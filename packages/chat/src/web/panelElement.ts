/**
 * <str-chat-panel>: the chat list and the open conversation: side by side (`layout="split"`),
 * one at a time (`stacked`), or by the width it has (`auto`). See the README.
 */

import { onKnownPublicKeyChange } from '@stufftr/signer';
import { strExportParts } from '@stufftr/ui';
import { StrElement, strStyles } from '@stufftr/ui/web';
import { html } from 'lit';
import { customElement, property, query } from 'lit/decorators.js';
import type { Chat } from '../chat';
import { endsWith } from '../chatDetails';
import type { ChatForm } from '../chatForm';
import type { ChatFilter } from '../listFilter';
import type { Conversation, SecurityLevel } from '../types';
import './chatElement';
import { type ChatMessages, DEFAULT_CHAT_MESSAGES } from '../chatMessages';
import type { NostrChat } from './chatElement';
import { panelStyles } from './chatStyles';
import './listElement';
import { jumpTo } from './threadView';

@customElement('str-chat-panel')
export class NostrChatPanel extends StrElement {
  static override styles = [...strStyles, panelStyles];

  @property({ attribute: false }) chat?: Chat;
  @property({ attribute: false }) messages?: Partial<ChatMessages>;
  /** The open conversation's id */
  @property({ reflect: true }) conversation?: string;
  /** The open thread of it: its first message's id */
  @property({ reflect: true }) thread?: string;
  @property() layout: 'split' | 'stacked' | 'auto' = 'auto';
  @property() filter: string | ChatFilter = '';
  @property() create = 'dm,group,community';
  @property() plugins?: string;
  @property() input?: string | ChatForm;
  @property({ attribute: 'view-plugins' }) viewPlugins?: string;
  @property() mode: 'read' | 'write' | 'read-write' = 'read-write';
  @property({ attribute: 'min-security' }) minSecurity: SecurityLevel = 'public';
  @property({ attribute: 'allow-downgrade', converter: (value) => value !== 'false' })
  allowDowngrade = true;
  /** Photos and files get a button of their own next to the + menu, not an item in it */
  @property({ type: Boolean, attribute: 'files-button' }) filesButton = false;
  @property({ reflect: true }) theme?: string;

  @query('str-chat') _chatElement?: NostrChat;

  _unfollow?: () => void;

  override connectedCallback(): void {
    super.connectedCallback();
    this._unfollow = onKnownPublicKeyChange((pubkey) => {
      if (!pubkey && !this.chat) this.conversation = undefined; // signed out
    });
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this._unfollow?.();
  }

  override willUpdate(changed: Map<string, unknown>): void {
    if (changed.has('theme')) this.classList.toggle('dark', this.theme === 'dark');
    // Another account: its chats are others
    if (changed.has('chat') && changed.get('chat') !== undefined) this.conversation = undefined;
  }

  _open(conversation: string | undefined): void {
    if (conversation !== this.conversation) this.thread = undefined;
    this.conversation = conversation;
  }

  /** Goes to a message, once its chat is open */
  _showMessage(chat: NostrChat, id: string): void {
    const { conversation } = this;
    if (chat._open?.id === conversation) {
      void jumpTo(chat, id);
      return;
    }
    const opened = (e: Event) => {
      if ((e as CustomEvent<Conversation>).detail.id !== conversation) return;
      void jumpTo(chat, id);
    };
    chat.addEventListener('chat-open', opened, { once: true });
  }

  /** Left from the list: the open chat may be it, or another channel of the community */
  _left(gone: Conversation, open: Conversation | undefined): void {
    if (endsWith(gone, open)) this._open(undefined);
  }

  _openThread(thread: string): void {
    this.thread = thread || undefined;
  }

  override render() {
    const m = { ...DEFAULT_CHAT_MESSAGES, ...this.messages };
    const { conversation } = this;
    return html`<div class="panel ${this.layout} ${conversation ? 'open' : ''}" part="container">
      <str-chat-list
        exportparts=${strExportParts}
        .chat=${this.chat}
        .messages=${this.messages}
        .selected=${conversation}
        .selectedThread=${this.thread}
        .filter=${this.filter}
        .create=${this.create}
        .minSecurity=${this.minSecurity}
        .allowDowngrade=${this.allowDowngrade}
        @chat-message=${(e: CustomEvent<string>) => {
          if (this._chatElement) this._showMessage(this._chatElement, e.detail);
        }}
        @chat-left=${(e: CustomEvent<Conversation>) => {
          const opened = this._chatElement?._opened;
          this._left(e.detail, opened?.type === 'open' ? opened.conversation : undefined);
        }}
        @chat-select=${(e: CustomEvent<Conversation>) => {
          this.thread = undefined;
          this._open(e.detail.id);
        }}
        @chat-thread=${(e: CustomEvent<string>) => this._openThread(e.detail)}
      >
        <slot name="start" slot="start"></slot>
        <slot name="end" slot="end"></slot>
      </str-chat-list>
      <str-chat
        exportparts=${strExportParts}
        .chat=${this.chat}
        .messages=${this.messages}
        .conversation=${conversation}
        .thread=${this.thread}
        @chat-thread=${(e: CustomEvent<string>) => this._openThread(e.detail)}
        .plugins=${this.plugins}
        .input=${this.input}
        .viewPlugins=${this.viewPlugins}
        .mode=${this.mode}
        .minSecurity=${this.minSecurity}
        .allowDowngrade=${this.allowDowngrade}
        ?files-button=${this.filesButton}
        @chat-open=${(e: CustomEvent<Conversation>) => this._open(e.detail.id)}
        @chat-left=${() => this._open(undefined)}
      >
        <button
          slot="back"
          type="button"
          class="str-icon-button back"
          part="button"
          aria-label=${m.back}
          title=${m.back}
          @click=${() => this._open(undefined)}
        >
          ←
        </button>
      </str-chat>
    </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-chat-panel': NostrChatPanel;
  }
}
