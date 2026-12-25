/** <str-chat-media>: a conversation's photos and files, the newest first. Parts: `media`, `button`. */

import { StrElement, strStyles } from '@stufftr/ui/web';
import { css, html, nothing } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import type { Chat } from '../chat';
import { type ChatMessages, DEFAULT_CHAT_MESSAGES } from '../chatMessages';
import { timeline } from '../timeline';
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
    const entries = timeline(chat.messages(this.conversation), chat.pubkey, { all: true });
    // As in the chat: files load by themselves where the user writes too, or all is public
    const transport = chat.conversation(this.conversation)?.transport;
    const auto =
      chat.transports.find((t) => t.id === transport)?.level === 'public' ||
      entries.some((e) => e.message.pubkey === chat.pubkey);
    const files = entries
      .filter((e) => !e.deleted)
      .reverse()
      .flatMap(({ message }) => chat.attachments(message).map((file) => ({ message, file })));
    if (files.length === 0) return html`<div class="str-empty">${m.noMedia}</div>`;
    return html`<div class="files">
      ${files.map(
        ({ message, file }) =>
          html`<str-chat-file
            exportparts="media, button"
            .chat=${chat}
            .message=${message}
            .attachment=${file}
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
