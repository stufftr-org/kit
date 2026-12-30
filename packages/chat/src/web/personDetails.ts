/**
 * <str-chat-person>: details of a person in chat — picture, nickname + real profile name,
 * NIP-05, about, copyable npub and chat link, inline nickname edit, shared chats, mute, and external profile link (#576).
 */

import { encodeNpub } from '@stufftr/core/nostr/nip19';
import { fetchProfiles, getCachedProfile } from '@stufftr/signer';
import { avatar, StrElement, strStyles } from '@stufftr/ui/web';
import '@stufftr/ui/web/copy';
import { html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { personChatLink } from '../browser/address';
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
      ({ conversation: c }) => isOneToOne(c) && c.members.includes(pubkey)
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
