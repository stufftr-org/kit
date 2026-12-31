/**
 * <str-chat-ask>: writes a question with choices that are answered by emoji (`questions.ts`):
 * Yes and No to start with, each choice with its own emoji. Fires `chat-ask` with the message to
 * send. Parts: `input`, `button`, `primary`, `menu`, `error`.
 */

import { StrElement, strStyles } from '@stufftr/ui/web';
import '@stufftr/ui/web/emoji-button';
import type { EmojiPick } from '@stufftr/ui/web/emoji-picker';
import { css, html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { live } from 'lit/directives/live.js';
import { type ChatMessages, DEFAULT_CHAT_MESSAGES } from '../chatMessages';
import { type Choice, isAskable, isSameEmoji, questionMessage } from '../questions';
import type { MessageDraft } from '../types';

/** The emoji that new choices get, in this order. As many choices as there are fit */
const EMOJI = ['👍', '👎', '🤷', '❤️', '🎉', '😂', '😮', '🙏', '👀', '🔥'];

@customElement('str-chat-ask')
export class StrChatAsk extends StrElement {
  static override styles = [
    ...strStyles,
    css`
      :host,
      form {
        display: grid;
        gap: var(--str-space-3);
      }
      .choice {
        display: flex;
        align-items: center;
        gap: var(--str-space-1);
      }
      .choice .str-input {
        flex: 1;
        min-width: 0;
      }
      .add {
        justify-self: start;
      }
    `,
  ];

  @property({ attribute: false }) messages: ChatMessages = DEFAULT_CHAT_MESSAGES;

  @state() _text = '';
  /** Yes and No in the chat's language, until the user changes the choices */
  @state() _changed?: readonly Choice[];

  get _choices(): readonly Choice[] {
    const { yes, no } = this.messages;
    return (
      this._changed ?? [
        { emoji: '👍', label: yes },
        { emoji: '👎', label: no },
      ]
    );
  }

  _set(at: number, change: Partial<Choice>): void {
    this._changed = this._choices.map((c, i) => (i === at ? { ...c, ...change } : c));
  }

  /** Another choice, with an emoji none has */
  async _add(): Promise<void> {
    const emoji = EMOJI.find((e) => !this._choices.some((c) => isSameEmoji(c.emoji, e)));
    if (!emoji) return;
    this._changed = [...this._choices, { emoji, label: '' }];
    await this.updateComplete;
    [...this.renderRoot.querySelectorAll<HTMLInputElement>('.choice input')].at(-1)?.focus();
  }

  _send(): void {
    const question = { text: this._text, choices: this._choices };
    if (!isAskable(question)) return;
    this.dispatchEvent(
      new CustomEvent<MessageDraft>('chat-ask', { detail: questionMessage(question) })
    );
  }

  /** Two choices have the same emoji: nobody could tell the answers apart */
  get _isDoubled(): boolean {
    return this._choices.some((a, i) =>
      this._choices.slice(i + 1).some((b) => isSameEmoji(a.emoji, b.emoji))
    );
  }

  _choice({ emoji, label }: Choice, at: number) {
    const m = this.messages;
    return html`<div class="choice">
      <str-emoji-button
        exportparts="button, menu"
        label=${m.choiceEmoji(at + 1)}
        @str-emoji=${(e: CustomEvent<EmojiPick>) => this._set(at, { emoji: e.detail.emoji })}
        >${emoji}</str-emoji-button
      >
      <input
        class="str-input"
        part="input"
        aria-label=${m.choice(at + 1)}
        placeholder=${m.choice(at + 1)}
        .value=${live(label)}
        @input=${(e: Event) => this._set(at, { label: (e.target as HTMLInputElement).value })}
      />
      <button
        type="button"
        class="str-icon-button"
        part="button"
        aria-label=${m.removeChoice(at + 1)}
        title=${m.removeChoice(at + 1)}
        ?disabled=${this._choices.length <= 2}
        @click=${() => {
          this._changed = this._choices.filter((_, i) => i !== at);
        }}
      >
        ×
      </button>
    </div>`;
  }

  override render() {
    const m = this.messages;
    const choices = this._choices;
    return html`<form
      @submit=${(e: SubmitEvent) => {
        e.preventDefault();
        this._send();
      }}
    >
      <label class="str-field">
        <span class="str-label">${m.question}</span>
        <input
          class="str-input"
          part="input"
          .value=${live(this._text)}
          @input=${(e: Event) => {
            this._text = (e.target as HTMLInputElement).value;
          }}
        />
      </label>
      ${choices.map((choice, i) => this._choice(choice, i))}
      ${
        choices.length < EMOJI.length
          ? html`<button
              type="button"
              class="add str-button str-text str-small"
              part="button"
              @click=${() => void this._add()}
            >
              ${m.addChoice}
            </button>`
          : nothing
      }
      ${this._isDoubled ? html`<div class="str-error" part="error" role="alert">${m.sameEmoji}</div>` : nothing}
      <div class="str-dialog-actions">
        <button
          type="submit"
          class="str-button str-filled"
          part="button primary"
          ?disabled=${!isAskable({ text: this._text, choices })}
        >
          ${m.send}
        </button>
      </div>
    </form>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-chat-ask': StrChatAsk;
  }
}
