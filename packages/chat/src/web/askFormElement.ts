/**
 * <str-chat-ask-form>: writes a question that is answered by a form (`forms.ts`): the question,
 * and the manifest whose fields are the form, searched or pasted. One that others couldn't fill in
 * (a draft, no post, a field for files) is refused here. Fires `chat-ask` with the message to
 * send. Parts: `input`, `button`, `primary`, `menu`, `error`.
 */

import { canonicalAddress, fetchManifestByATag } from '@stufftr/manifest/lookup';
import { isManifestDraft } from '@stufftr/posts/browser';
import { StrElement, strStyles } from '@stufftr/ui/web';
import '@stufftr/ui/web/search-box';
import type { SearchPick } from '@stufftr/ui/web/search-box';
import { css, html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { live } from 'lit/directives/live.js';
import { type ChatMessages, DEFAULT_CHAT_MESSAGES } from '../chatMessages';
import { asksForFiles, formQuestion } from '../forms';
import type { MessageDraft } from '../types';
import { manifestSearch } from './manifestSearch';

@customElement('str-chat-ask-form')
export class StrChatAskForm extends StrElement {
  static override styles = [
    ...strStyles,
    css`
      :host,
      form {
        display: grid;
        gap: var(--str-space-3);
      }
      p {
        margin: 0;
        overflow-wrap: anywhere;
      }
    `,
  ];

  @property({ attribute: false }) messages: ChatMessages = DEFAULT_CHAT_MESSAGES;

  @state() _text = '';
  @state() _form?: { address: string; name: string };
  @state() _error = '';
  _picked = '';

  async _pick(picked: string): Promise<void> {
    const { messages: m } = this;
    const address = canonicalAddress(picked);
    this._picked = address;
    this._form = undefined;
    this._error = isManifestDraft(address) ? m.formDraft : '';
    if (this._error) return;
    const manifest = (await fetchManifestByATag(address).catch(() => undefined))?.manifest;
    // Another one was picked meanwhile
    if (this._picked !== address) return;
    if (!manifest) this._error = m.noForm;
    else if (asksForFiles(manifest)) this._error = m.formFiles;
    else this._form = { address, name: manifest.metadata?.name ?? manifest.id };
  }

  _send(): void {
    if (!this._form || !this._text.trim()) return;
    this.dispatchEvent(
      new CustomEvent<MessageDraft>('chat-ask', {
        detail: formQuestion(this._text, this._form.address),
      })
    );
  }

  override render() {
    const { messages: m, _form: form } = this;
    return html`<form
      @submit=${(e: SubmitEvent) => {
        e.preventDefault();
        this._send();
      }}
    >
      <p class="str-hint">${m.askFormAbout}</p>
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
      <str-search-box
        .searches=${[manifestSearch(m.formSearch)]}
        placeholder=${m.formHint}
        exportparts="input, menu, avatar"
        @str-search-pick=${(e: CustomEvent<SearchPick>) => {
          e.stopPropagation();
          void this._pick(e.detail.result.id);
        }}
      ></str-search-box>
      ${form ? html`<p>${form.name}</p>` : nothing}
      ${this._error ? html`<div class="str-error" part="error" role="alert">${this._error}</div>` : nothing}
      <div class="str-dialog-actions">
        <button
          type="submit"
          class="str-button str-filled"
          part="button primary"
          ?disabled=${!form || !this._text.trim()}
        >
          ${m.send}
        </button>
      </div>
    </form>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-chat-ask-form': StrChatAskForm;
  }
}
