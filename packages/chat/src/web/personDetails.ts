/**
 * <str-chat-person>: details of a person in chat — picture, nickname + real profile name,
 * NIP-05, about, copyable npub and chat link, inline nickname edit, shared chats, mute, block, and external profile link (#576).
 */

import { encodeNpub } from '@stufftr/core/nostr/nip19';
import '@stufftr/plugin-profile/web/follow';
import { fetchProfiles, getCachedProfile } from '@stufftr/signer';
import { avatar, StrElement, strStyles } from '@stufftr/ui/web';
import '@stufftr/ui/web/copy';
import { html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { personChatLink } from '../browser/address';
import { isGuest } from '../browser/chats';
import type { Chat } from '../chat';
import { type ChatMessages, DEFAULT_CHAT_MESSAGES } from '../chatMessages';
import { conversationName, nameOf, pictureOf, profileNameOf } from '../people';
import { isOneToOne, transportName } from '../security';
import { isMuted } from '../settings';
import type { ConversationSummary } from '../summary';
import { personDetailsStyles } from './personDetailsStyles';

const copyChatLink = (pubkey: string, m: ChatMessages) => {
  const link = personChatLink(pubkey);
  if (!link) return nothing;
  return html`<str-copy
    variant="outlined"
    label=${m.copyChatLink}
    text=${link}
    .messages=${{ copied: m.copied, failed: m.copyFailed }}
  ></str-copy>`;
};

@customElement('str-chat-person')
export class StrChatPerson extends StrElement {
  static override styles = [...strStyles, personDetailsStyles];

  @property({ attribute: false }) chat?: Chat;
  @property() pubkey = '';
  /** Nobody is signed in: says that writing to them needs it */
  @property({ type: Boolean, attribute: 'signed-out' }) signedOut = false;
  @property({ attribute: false }) messages: ChatMessages = DEFAULT_CHAT_MESSAGES;

  @state() _chats: readonly ConversationSummary[] = [];
  @state() _nickname = '';
  @state() _isBlocking = false;
  @state() _error = '';

  override async firstUpdated(): Promise<void> {
    if (!this.pubkey) return;
    this._nickname = this.chat?.nicknames()[this.pubkey] ?? '';
    await Promise.all([
      fetchProfiles([this.pubkey], { again: true }).catch(() => undefined),
      this._loadChats(),
    ]);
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

  async _toggleBlock(): Promise<void> {
    const { chat, pubkey } = this;
    if (!chat || this._isBlocking) return;
    this._isBlocking = true;
    this._error = '';
    const result = await chat.block(pubkey, !chat.isBlocked(pubkey));
    this._isBlocking = false;
    if (!result.success) this._error = this.messages.failed(result.error.message);
  }

  _openChat(id: string): void {
    this.dispatchEvent(
      new CustomEvent('chat-open-id', { detail: id, bubbles: true, composed: true })
    );
    this.dispatchEvent(new Event('close'));
  }

  /** Mutes the user's chat with them */
  _muteButton() {
    const { messages: m, pubkey } = this;
    const dm = this._chats.find(
      ({ conversation: c }) => isOneToOne(c) && c.members.includes(pubkey)
    );
    if (!dm) return nothing;
    return html`<button
      type="button"
      class="str-button str-outlined str-small"
      @click=${() => void this._toggleMute(dm)}
    >
      ${isMuted(dm.settings) ? m.unmute : m.mute}
    </button>`;
  }

  _blockButton(name: string) {
    const { chat, messages: m, pubkey } = this;
    if (!chat || pubkey === chat.pubkey || isGuest(chat)) return nothing;
    return html`<button
      type="button"
      class="str-button str-outlined str-small"
      ?disabled=${this._isBlocking}
      @click=${() => void this._toggleBlock()}
    >
      ${chat.isBlocked(pubkey) ? m.unblock : m.block(name)}
    </button>`;
  }

  /** That they're blocked, and why a change didn't work */
  _blockStatus() {
    const { chat, messages: m, pubkey, _error: error } = this;
    return html`${chat?.isBlocked(pubkey) ? html`<div class="sub" role="status">${m.blocked}</div>` : nothing}
    ${error ? html`<div class="str-message str-error" role="alert">${error}</div>` : nothing}`;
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
    return html`<div class="top">
        ${avatar(display, pictureOf(pubkey))}
        <div class="identity">
          <div class="title">${display}</div>
          ${hasNickname ? html`<div class="sub">${real}</div>` : nothing}
          ${profile?.nip05 ? html`<div class="sub">${profile.nip05}</div>` : nothing}
        </div>
        ${pubkey === chat?.pubkey ? nothing : html`<str-follow person=${pubkey}></str-follow>`}
      </div>
      ${profile?.about ? html`<p class="about">${profile.about}</p>` : nothing}
      ${this.signedOut ? html`<p class="str-message" role="status">${m.signInToWrite(display)}</p>` : nothing}
      <div class="row">
        <span class="npub" title=${npub}>${npub}</span>
        <str-copy
          variant="tonal"
          label=${m.copyNpub}
          text=${npub}
          .messages=${{ copied: m.copied, failed: m.copyFailed }}
        ></str-copy>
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
        ${this.signedOut ? nothing : copyChatLink(pubkey, m)}
        ${this._muteButton()} ${this._blockButton(display)}
        <a
          class="str-button str-outlined str-small"
          href=${`https://njump.me/${npub}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          ${m.openProfile}
        </a>
      </div>
      ${this._blockStatus()}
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
