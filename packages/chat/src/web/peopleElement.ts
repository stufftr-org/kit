/**
 * <str-chat-people>: picking people for a chat, those picked and a search for more by name, npub or
 * nprofile. The people of the user's chats are offered first. Part of "New chat" and of "Add
 * people", which gives the group as `conversation`: its members aren't offered, and who can't be
 * added to it yet is marked. Fires `chat-people` with the pubkeys of those picked who can be in the
 * chat. Parts: `input`, `menu`, `avatar`.
 */

import { type PersonResult, peopleSearch } from '@stufftr/plugin-profile';
import { fetchProfiles } from '@stufftr/signer';
import { avatar, StrElement, strStyles } from '@stufftr/ui/web';
import '@stufftr/ui/web/removable-chip';
import '@stufftr/ui/web/search-box';
import type { SearchPick } from '@stufftr/ui/web/search-box';
import { html, nothing, type PropertyValues } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import type { Chat } from '../chat';
import { type ChatMessages, DEFAULT_CHAT_MESSAGES } from '../chatMessages';
import { chatPeople, nameOf, pictureOf } from '../people';
import type { Conversation } from '../types';
import { peopleStyles } from './listStyles';

const shownName = (
  { id, profile }: PersonResult,
  self: string | undefined,
  m: ChatMessages
): string =>
  id === self ? m.noteToSelf : profile?.display_name?.trim() || profile?.name?.trim() || nameOf(id);

@customElement('str-chat-people')
export class StrChatPeople extends StrElement {
  static override styles = [...strStyles, peopleStyles];

  @property({ attribute: false }) chat?: Chat;
  /** The group they are added to; without it a new chat's people, the user themselves too */
  @property({ attribute: false }) conversation?: Conversation;
  @property({ attribute: false }) messages: ChatMessages = DEFAULT_CHAT_MESSAGES;
  /** Who is picked to start with; the user's picks are kept apart, as each render sets this again */
  @property({ attribute: false }) picked: readonly PersonResult[] = [];
  @state() _picked: readonly PersonResult[] = [];

  /** Those of them who can't be added yet */
  @state() _missing: readonly string[] = [];
  /** The people of the user's chats */
  @state() _known: readonly string[] = [];

  override willUpdate(changed: PropertyValues): void {
    if (changed.has('picked')) this._picked = this.picked;
  }

  override firstUpdated(): void {
    const { chat } = this;
    void chat?.list().then((list) => {
      this._known = chatPeople(
        list.map((s) => s.conversation),
        chat.pubkey
      );
    });
  }

  _tell(): void {
    const detail = this._picked.map((p) => p.id).filter((id) => !this._missing.includes(id));
    this.dispatchEvent(new CustomEvent('chat-people', { detail }));
  }

  async _pick(person: PersonResult): Promise<void> {
    const { chat, conversation } = this;
    if (this._picked.some((p) => p.id === person.id)) return;
    this._picked = [...this._picked, person];
    // A pasted key comes without its profile: its name once it's loaded
    if (!person.profile) {
      void fetchProfiles([person.id]).then(
        () => this.requestUpdate(),
        () => undefined
      );
    }
    this._tell();
    if (!chat || !conversation) return;
    // Not known, e.g. offline: adding them says what is wrong
    const reached = await chat.canInvite(conversation.id, [person.id]).catch(() => [person.id]);
    if (reached.includes(person.id) || !this._picked.some((p) => p.id === person.id)) return;
    this._missing = [...this._missing, person.id];
    this._tell();
  }

  _unpick(pubkey: string): void {
    this._picked = this._picked.filter((p) => p.id !== pubkey);
    this._missing = this._missing.filter((id) => id !== pubkey);
    this._tell();
  }

  _chip(person: PersonResult, self: string | undefined) {
    const { messages: m } = this;
    const name = shownName(person, self, m);
    return html`<str-removable-chip
      class="person"
      label=${name}
      .value=${this._missing.includes(person.id) ? m.notYet : undefined}
      remove-label=${m.removePerson(name)}
      @str-remove=${() => this._unpick(person.id)}
    >
      <span slot="start">${avatar(name, person.picture ?? pictureOf(person.id))}</span>
    </str-removable-chip>`;
  }

  override render() {
    const { chat, conversation, messages: m, _picked: picked } = this;
    const self = conversation ? undefined : chat?.pubkey;
    const people = peopleSearch({
      known: this._known,
      exclude: [...(conversation?.members ?? []), ...picked.map((p) => p.id)],
      label: m.people,
      selfLabel: m.noteToSelf,
      knownLabel: m.inYourChats,
      ...(self ? { self } : {}),
    });
    return html`<div class="str-field">
      <span class="str-label">${m.people}</span>
      ${
        picked.length > 0
          ? html`<div class="picked">${picked.map((person) => this._chip(person, self))}</div>`
          : nothing
      }
      ${
        this._missing.length > 0
          ? html`<span class="str-hint" role="status">${m.notYetHint}</span>`
          : nothing
      }
      <str-search-box
        .searches=${[people]}
        placeholder=${m.peopleHint}
        exportparts="input, menu, avatar"
        @str-search-pick=${(e: CustomEvent<SearchPick>) => void this._pick(e.detail.result)}
      ></str-search-box>
    </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-chat-people': StrChatPeople;
  }
}
