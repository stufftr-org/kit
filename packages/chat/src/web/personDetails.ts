/**
 * <str-chat-person>: details of a person in chat — picture, nickname + real profile name,
 * NIP-05, about, copyable npub, inline nickname edit, shared chats, mute, and external profile link (#576).
 */

import { encodeNpub } from '@stufftr/core/nostr/nip19';
import { fetchProfiles, getCachedProfile } from '@stufftr/signer';
import { StrElement, strStyles } from '@stufftr/ui/web';
import { css, html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import type { Chat, ConversationSummary } from '../chat';
import { conversationName, nameOf, pictureOf, profileNameOf } from '../people';
import { isMuted } from '../settings';
import { transportName } from './chatHeader';
import { type ChatMessages, DEFAULT_CHAT_MESSAGES } from './chatMessages';
import { avatar } from './parts';

const styles = css`
  :host {
    display: flex;
    flex-direction: column;
    gap: var(--str-space-3);
  }
  .top {
    display: flex;
    align-items: center;
    gap: var(--str-space-3);
  }
  .top .str-avatar {
    width: 3.5rem;
    height: 3.5rem;
    font-size: var(--str-text-lg);
  }
  .identity {
    min-width: 0;
  }
  .title {
    font-weight: 600;
    font-size: var(--str-text-md);
  }
  .sub {
    color: var(--str-color-on-surface-variant);
    font-size: var(--str-text-sm);
    overflow-wrap: anywhere;
  }
  .about {
    margin: 0;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    font-size: var(--str-text-sm);
  }
  .row {
    display: flex;
    align-items: center;
    gap: var(--str-space-2);
  }
  .npub {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    font-family: var(--str-font-mono);
    font-size: var(--str-text-xs);
    color: var(--str-color-on-surface-variant);
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--str-space-2);
  }
  .chats {
    display: flex;
    flex-direction: column;
    gap: var(--str-space-1);
  }
`;

@customElement('str-chat-person')
export class StrChatPerson extends StrElement {
  static override styles = [...strStyles, styles];

  @property({ attribute: false }) chat?: Chat;
  @property() pubkey = '';
  @property({ attribute: false }) messages: ChatMessages = DEFAULT_CHAT_MESSAGES;

  @state() _chats: readonly ConversationSummary[] = [];
  @state() _nickname = '';
  @state() _copied = false;

  override async firstUpdated(): Promise<void> {
    if (!this.pubkey) return;
    this._nickname = this.chat?.nicknames()[this.pubkey] ?? '';
    await Promise.all([fetchProfiles([this.pubkey]).catch(() => undefined), this._loadChats()]);
    this.requestUpdate();
  }

  async _loadChats(): Promise<void> {
    const all = (await this.chat?.list()) ?? [];
    this._chats = all.filter((s) => s.conversation.members.includes(this.pubkey));
  }

  async _saveNickname(e: SubmitEvent): Promise<void> {
    e.preventDefault();
    await this.chat?.setNickname(this.pubkey, this._nickname);
    this.requestUpdate();
  }

  async _toggleMute(summary: ConversationSummary): Promise<void> {
    if (!this.chat) return;
    const muted = isMuted(summary.settings);
    await this.chat.configure(summary.conversation.id, { muted: !muted });
    await this._loadChats();
  }

  _openChat(id: string): void {
    this.dispatchEvent(
      new CustomEvent('chat-open-id', { detail: id, bubbles: true, composed: true })
    );
    this.dispatchEvent(new Event('close'));
  }

  override render() {
    const { chat, pubkey, messages: m } = this;
    if (!pubkey) return nothing;
    const profile = getCachedProfile(pubkey);
    const names = chat?.nicknames();
    const display = nameOf(pubkey, names);
    const real = profileNameOf(pubkey);
    const hasNickname = !!names?.[pubkey]?.trim() && real !== display;
    const npub = encodeNpub(pubkey) ?? pubkey;
    const dm = this._chats.find(
      (s) => s.conversation.members.length === 2 && s.conversation.members.includes(pubkey)
    );
    return html`<div class="top">
        ${avatar(display, pictureOf(pubkey))}
        <div class="identity">
          <div class="title">${display}</div>
          ${hasNickname ? html`<div class="sub">${real}</div>` : nothing}
          ${profile?.nip05 ? html`<div class="sub">${profile.nip05}</div>` : nothing}
        </div>
      </div>
      ${profile?.about ? html`<p class="about">${profile.about}</p>` : nothing}
      <div class="row">
        <span class="npub" title=${npub}>${npub}</span>
        <button
          type="button"
          class="str-button str-tonal str-small"
          @click=${() => {
            void navigator.clipboard.writeText(npub);
            this._copied = true;
          }}
        >
          ${this._copied ? m.copied : m.copyNpub}
        </button>
      </div>
      ${
        chat && pubkey !== chat.pubkey
          ? html`<form class="row" @submit=${(e: SubmitEvent) => void this._saveNickname(e)}>
              <input
                class="str-input"
                aria-label=${m.nickname}
                placeholder=${m.nickname}
                .value=${this._nickname}
                @input=${(e: Event) => {
                  this._nickname = (e.target as HTMLInputElement).value;
                }}
              />
              <button type="submit" class="str-button str-tonal str-small">${m.saveName}</button>
            </form>`
          : nothing
      }
      <div class="actions">
        ${
          dm
            ? html`<button
                type="button"
                class="str-button str-outlined str-small"
                @click=${() => void this._toggleMute(dm)}
              >
                ${isMuted(dm.settings) ? m.unmute : m.mute}
              </button>`
            : nothing
        }
        <a
          class="str-button str-outlined str-small"
          href=${`https://njump.me/${npub}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          ${m.openProfile}
        </a>
      </div>
      ${
        this._chats.length > 0 && chat
          ? html`<div class="chats">
              <div class="sub">${m.chatsWithPerson}</div>
              ${this._chats.map((s) => {
                const title = conversationName(s.conversation, chat.pubkey, m.you, {
                  title: s.settings.title,
                  nicknames: names,
                });
                return html`<button
                  type="button"
                  class="str-list-item"
                  @click=${() => this._openChat(s.conversation.id)}
                >
                  <span>${title}</span>
                  <span class="sub">${transportName(s.conversation.transport, m)}</span>
                </button>`;
              })}
            </div>`
          : nothing
      }`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-chat-person': StrChatPerson;
  }
}
