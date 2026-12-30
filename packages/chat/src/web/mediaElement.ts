/** <str-chat-media>: a conversation's photos and files, the newest first. Parts: `media`, `button`. */

import { StrElement, strStyles } from '@stufftr/ui/web';
import { css, html, nothing } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import type { Chat } from '../chat';
import { filesOf, loadsFiles } from '../chatFiles';
import { type ChatMessages, DEFAULT_CHAT_MESSAGES } from '../chatMessages';
import './fileElement';

@customElement('str-chat-media')
export class StrChatMedia extends StrElement {
  static override styles = [
    ...strStyles,
    css`
      .files {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(8rem, 1fr));
        gap: var(--str-space-2);
        align-items: center;
      }
    `,
  ];

  @property({ attribute: false }) chat?: Chat;
  @property() conversation = '';
  @property({ attribute: false }) messages: ChatMessages = DEFAULT_CHAT_MESSAGES;

  override render() {
    const { chat, messages: m } = this;
    if (!chat) return nothing;
    const auto = loadsFiles(chat, this.conversation);
    const files = filesOf(chat, this.conversation).reverse();
    if (files.length === 0) return html`<div class="str-empty">${m.noMedia}</div>`;
    return html`<div class="files">
      ${files.map(
        ({ message, file }) =>
          html`<str-chat-file
            exportparts="media, button"
            .chat=${chat}
            .message=${message}
            .attachment=${file}
            .among=${files}
            .messages=${m}
            ?auto=${auto}
          ></str-chat-file>`
      )}
    </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-chat-media': StrChatMedia;
  }
}
