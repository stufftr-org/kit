/**
 * <str-chat-add-people>: the dialog that adds people to a group: found by name, several at once.
 * Those who can't be added yet are marked. Part of `<str-chat-details>`. Fires `chat-add` with the
 * pubkeys to add, and `close`. Parts: `button`, `input`, `menu`, `avatar`.
 */

import type { PersonResult } from '@stufftr/plugin-profile';
import { fetchProfiles } from '@stufftr/signer';
import { StrElement, strStyles } from '@stufftr/ui/web';
import '@stufftr/ui/web/dialog';
import { html } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import type { Chat } from '../chat';
import { type ChatMessages, DEFAULT_CHAT_MESSAGES } from '../chatMessages';
import { chatPeople } from '../people';
import type { Conversation } from '../types';
import { newChatStyles } from './listStyles';
import { peopleField } from './peopleField';

@customElement('str-chat-add-people')
export class StrChatAddPeople extends StrElement {
  static override styles = [...strStyles, newChatStyles];

  @property({ attribute: false }) chat?: Chat;
  @property({ attribute: false }) conversation?: Conversation;
  @property({ attribute: false }) messages: ChatMessages = DEFAULT_CHAT_MESSAGES;

  @state() _picked: readonly PersonResult[] = [];
  /** Those of them who can't be added yet */
  @state() _missing: readonly string[] = [];
  /** The user's chats: their people are offered first */
  @state() _known: readonly Conversation[] = [];

  override firstUpdated(): void {
    void this.chat?.list().then((list) => {
      this._known = list.map((s) => s.conversation);
    });
  }

  async _pick(person: PersonResult): Promise<void> {
    const { chat, conversation } = this;
    if (!chat || !conversation || this._picked.some((p) => p.id === person.id)) return;
    this._picked = [...this._picked, person];
    // A pasted key comes without its profile: its name once it's loaded
    if (!person.profile) {
      void fetchProfiles([person.id]).then(
        () => this.requestUpdate(),
        () => undefined
      );
    }
    // Not known, e.g. offline: adding them says what is wrong
    const reached = await chat.canInvite(conversation.id, [person.id]).catch(() => [person.id]);
    if (!reached.includes(person.id)) this._missing = [...this._missing, person.id];
  }

  _unpick(pubkey: string): void {
    this._picked = this._picked.filter((p) => p.id !== pubkey);
    this._missing = this._missing.filter((id) => id !== pubkey);
  }

  _shownMissing(): string[] {
    return this._missing.filter((id) => this._picked.some((p) => p.id === id));
  }

  _addable(): string[] {
    return this._picked.map((p) => p.id).filter((id) => !this._missing.includes(id));
  }

  _submit(e: SubmitEvent): void {
    e.preventDefault();
    const detail = this._addable();
    if (detail.length > 0) this.dispatchEvent(new CustomEvent('chat-add', { detail }));
  }

  override render() {
    const { chat, conversation, messages: m } = this;
    return html`<str-dialog open heading=${m.addPerson} @close=${(e: Event) => {
      e.stopPropagation();
      this.dispatchEvent(new Event('close'));
    }}>
      <form class="form" @submit=${this._submit}>
        ${peopleField({
          messages: m,
          picked: this._picked,
          known: chat ? chatPeople(this._known, chat.pubkey) : [],
          exclude: conversation?.members ?? [],
          missing: this._shownMissing(),
          on: {
            pick: (person) => void this._pick(person),
            unpick: (pubkey) => this._unpick(pubkey),
          },
        })}
        <button
          type="submit"
          class="str-button str-filled"
          part="button primary"
          ?disabled=${this._addable().length === 0}
        >
          ${m.add}
        </button>
      </form>
    </str-dialog>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-chat-add-people': StrChatAddPeople;
  }
}
