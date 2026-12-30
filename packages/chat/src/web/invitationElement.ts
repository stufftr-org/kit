/**
 * <str-chat-invitation>: who can't use the more secure chat yet, and an invitation to it (#1039). Its
 * text can be changed; only a press sends it, as a private message, copies or shares it.
 * Fires `invitation-sent`. Parts: `input`, `button`, `error`.
 */

import { fetchProfiles } from '@stufftr/signer';
import { StrElement, strStyles } from '@stufftr/ui/web';
import '@stufftr/ui/web/copy';
import { css, html, nothing, type PropertyValues } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { personChatLink } from '../browser/address';
import type { Chat } from '../chat';
import { type ChatMessages, DEFAULT_CHAT_MESSAGES } from '../chatMessages';
import { textMessage } from '../messages';
import { sendPrivately } from '../openConversation';
import { nameOf } from '../people';
import type { TransportChoice } from '../security';

type NeedsChoice = Extract<TransportChoice, { type: 'needsChoice' }>;

const namesOf = (people: readonly string[]): string => people.map((p) => nameOf(p)).join(', ');

@customElement('str-chat-invitation')
export class StrChatInvitation extends StrElement {
  static override styles = [
    ...strStyles,
    css`
      :host {
        display: flex;
        flex-direction: column;
        gap: var(--str-space-2);
      }
      p {
        margin: 0;
      }
    `,
  ];

  @property({ attribute: false }) chat?: Chat;
  @property({ attribute: false }) choice?: NeedsChoice;
  @property({ attribute: false }) messages: ChatMessages = DEFAULT_CHAT_MESSAGES;

  @state() _text = '';
  @state() _busy = false;
  @state() _sent = false;
  @state() _error = '';

  override willUpdate(changed: PropertyValues): void {
    if (!changed.has('choice') && !changed.has('chat')) return;
    const { messages: m, chat, choice } = this;
    const link = chat && personChatLink(chat.pubkey);
    const isRenewal = choice?.outdated?.length === choice?.missing.length;
    const text = isRenewal ? m.renewText : m.inviteText;
    this._text = link ? `${text}\n\n${m.inviteLink(link)}` : text;
    this._sent = false;
    this._error = '';
    void fetchProfiles([...(choice?.missing ?? [])])
      .catch(() => undefined)
      .then(() => this.requestUpdate());
  }

  async _send(e: SubmitEvent): Promise<void> {
    e.preventDefault();
    const { chat, _text: text, choice } = this;
    if (!chat || !choice || !text.trim() || this._busy) return;
    this._busy = true;
    const sent = await sendPrivately(chat, choice.missing, textMessage(text.trim()));
    this._busy = false;
    this._error = sent.success ? '' : this.messages.failed(sent.error.message);
    this._sent = sent.success;
    if (sent.success) this.dispatchEvent(new CustomEvent('invitation-sent'));
  }

  _outside() {
    const { messages: m, _text: text } = this;
    const canShare = typeof navigator.share === 'function';
    return html`<str-copy
        exportparts="button"
        size="medium"
        label=${m.invite}
        text=${text}
        .messages=${{ copied: m.invited, failed: m.copyFailed }}
      ></str-copy>
      ${
        canShare
          ? html`<button
              type="button"
              class="str-button str-outlined"
              part="button"
              @click=${() => void navigator.share({ text }).catch(() => undefined)}
            >
              ${m.shareInvitation}
            </button>`
          : nothing
      }`;
  }

  override render() {
    const { messages: m, choice } = this;
    if (!choice) return nothing;
    const { missing, outdated = [] } = choice;
    const names = namesOf(missing);
    const never = missing.filter((person) => !outdated.includes(person));
    const canSend = choice.alternatives.some(({ id }) => id === 'nip17');
    if (this._sent) return html`<p role="status">${m.invitationSent(names)}</p>`;
    return html`${never.length > 0 ? html`<p>${m.missingText(namesOf(never))}</p>` : nothing}
    ${outdated.length > 0 ? html`<p>${m.outdatedText(namesOf(outdated))}</p>` : nothing}
    <form class="str-field" @submit=${this._send}>
      <label class="str-label" for="text">${m.inviteLabel}</label>
      <textarea
        id="text"
        class="str-input"
        part="input"
        rows="6"
        .value=${this._text}
        @input=${(e: Event) => {
          this._text = (e.target as HTMLTextAreaElement).value;
        }}
      ></textarea>
      <p class="str-hint">${canSend ? m.inviteSendHint(names) : m.inviteOutsideHint}</p>
      <div class="str-toolbar">
        ${
          canSend
            ? html`<button
                class="str-button str-filled"
                part="button primary"
                ?disabled=${this._busy || !this._text.trim()}
              >
                ${this._busy ? m.sending : m.sendInvitation}
              </button>`
            : nothing
        }
        ${this._outside()}
      </div>
      ${
        this._error
          ? html`<p class="str-message str-error" part="error" role="alert">${this._error}</p>`
          : nothing
      }
    </form>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-chat-invitation': StrChatInvitation;
  }
}
