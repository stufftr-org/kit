/**
 * <str-chat-form>: the form under a question (#1008), drawn from the manifest it names. Only its
 * fields show (`<str-post-fields>`), so whoever wrote the form can't add buttons, lists or
 * pictures, and nothing is published. It opens with `auto`, else when the user asks, as the
 * manifest comes from relays. Nobody has to answer: "Not now" folds it away and sends nothing.
 * Around the chat's input (an app's own form, `<str-chat form>`) it stands in its place, always
 * with "Write a message" as the way back to it.
 * Fires `chat-answer` with the message to send. Parts: `button`, `primary`, `input`, `error`.
 */

import { fetchManifestByATag } from '@stufftr/manifest/lookup';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import { StrElement, strStyles } from '@stufftr/ui/web';
import { css, html, nothing, type PropertyValues } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { type ChatMessages, DEFAULT_CHAT_MESSAGES } from '../chatMessages';
import {
  answerText,
  asksForFiles,
  type FormValues,
  filledIn,
  formAnswer,
  formOf,
  formProblems,
  startValues,
} from '../forms';
import type { ChatMessage, MessageDraft } from '../types';

@customElement('str-chat-form')
export class StrChatForm extends StrElement {
  static override styles = [
    ...strStyles,
    css`
      :host {
        display: grid;
        grid-template-columns: minmax(0, 1fr);
        justify-items: start;
        margin-top: var(--str-space-2);
      }
      /* On colors of its own, whatever the message's is */
      form {
        display: grid;
        gap: var(--str-space-3);
        box-sizing: border-box;
        width: 20rem;
        max-width: 100%;
        max-height: 60vh;
        overflow-y: auto;
        padding: var(--str-space-3);
        border-radius: var(--str-radius-md);
        background: var(--str-color-surface);
        color: var(--str-color-on-surface);
      }
      /* An app's own form, as wide as the input it stands for */
      form.own {
        width: 100%;
      }
      button.own {
        margin-inline: var(--str-space-3);
      }
      ::slotted(*) {
        justify-self: stretch;
      }
    `,
  ];

  /** The manifest's address (`30078:…`) */
  @property() address = '';
  /** The question it answers; none for an app's own form */
  @property({ attribute: false }) message?: Pick<ChatMessage, 'id' | 'pubkey' | 'content'>;
  @property({ type: Boolean }) auto = false;
  /** Only the input inside shows: the user replies or edits */
  @property({ type: Boolean }) aside = false;
  @property({ attribute: false }) messages: ChatMessages = DEFAULT_CHAT_MESSAGES;

  @state() _isOpen = false;
  @state() _form?: NostrPostManifest;
  @state() _values: FormValues = {};
  @state() _problems: readonly string[] = [];
  /** Opened by itself once: after "Not now" or an answer, only when the user asks */
  _hasOpened = false;

  override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has('address') && changed.get('address')) {
      this._form = undefined;
      this._isOpen = false;
      this._hasOpened = false;
    }
    if (this.auto && !this._hasOpened) void this._open();
  }

  async _open(): Promise<void> {
    this._hasOpened = true;
    this._isOpen = true;
    this._problems = [];
    if (this._form) return;
    const { address } = this;
    const [found] = await Promise.all([
      fetchManifestByATag(address).catch(() => undefined),
      import('@stufftr/web'),
    ]);
    if (address !== this.address) return;
    if (!found) this._problems = [this.messages.noForm];
    else if (asksForFiles(found.manifest)) this._problems = [this.messages.formFiles];
    else {
      this._form = formOf(found.manifest);
      this._values = startValues(this._form);
    }
  }

  _close(): void {
    this._isOpen = false;
  }

  _send(): void {
    const { _form: form, message, address, messages } = this;
    if (!form) return;
    this._problems = formProblems(form, this._values);
    if (this._problems.length > 0) return;
    const values = filledIn(form, this._values);
    if (Object.keys(values).length === 0) return;
    const about = message?.content ?? form.metadata?.name ?? form.id;
    const text = answerText(about, form, values, messages);
    this.dispatchEvent(
      new CustomEvent<MessageDraft>('chat-answer', {
        detail: formAnswer(message, address, values, text),
      })
    );
    this._values = startValues(form);
    // An app's own form is there for the next one
    if (message) this._close();
  }

  override render() {
    const { messages: m, _form: form } = this;
    if (this.aside) return html`<slot></slot>`;
    if (!this._isOpen) {
      return html`<button
        type="button"
        class="str-button str-tonal str-small ${this.message ? '' : 'own'}"
        part="button"
        title=${this._form ? nothing : m.loadHint}
        @click=${() => void this._open()}
      >
        ${this.message ? m.answerForm : m.openForm}
      </button>
      <slot></slot>`;
    }
    return html`<form
      class=${this.message ? '' : 'own'}
      @submit=${(e: SubmitEvent) => {
        e.preventDefault();
        this._send();
      }}
    >
      ${
        form
          ? html`<str-post-fields
              exportparts="input"
              .manifest=${form}
              .value=${this._values}
              @change=${(e: CustomEvent<{ value: FormValues } | undefined>) => {
                if (e.detail) this._values = e.detail.value;
              }}
            ></str-post-fields>`
          : nothing
      }
      ${this._problems.map(
        (problem) => html`<div class="str-error" part="error" role="alert">${problem}</div>`
      )}
      <div class="str-toolbar">
        ${
          form
            ? html`<button type="submit" class="str-button str-filled" part="button primary">
                ${m.send}
              </button>`
            : nothing
        }
        <button
          type="button"
          class="str-button str-text"
          part="button"
          @click=${() => this._close()}
        >
          ${this.message ? m.notNow : m.writeMessage}
        </button>
      </div>
    </form>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-chat-form': StrChatForm;
  }
}
