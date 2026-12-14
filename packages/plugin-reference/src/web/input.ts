import type { PostField } from '@stufftr/plugins/types';
import { StrElement, strStyles } from '@stufftr/ui/web';
import { html } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { referenceList, referenceTag, urlToAdd } from '../core';
import { DEFAULT_REFERENCE_MESSAGES, type ReferenceMessages } from './referenceMessages';
import { referenceInputStyles } from './referenceStyles';

@customElement('str-reference-input')
export class StrReferenceInput extends StrElement {
  static override styles = [...strStyles, referenceInputStyles];

  /** The items: URLs and NIP-21 URIs (#651); older JSON values are read too */
  @property({ attribute: false })
  value: unknown = [];

  @property({ type: Object })
  field: PostField | null = null;

  @property({ attribute: false }) messages: Partial<ReferenceMessages> = {};

  @state() private _draftUrl = '';

  private get _m(): ReferenceMessages {
    return { ...DEFAULT_REFERENCE_MESSAGES, ...this.messages };
  }

  private _emit(next: string[]) {
    this.value = next;
    this.dispatchEvent(
      new CustomEvent('str-value-changed', {
        detail: { value: next },
        bubbles: true,
        composed: true,
      })
    );
  }

  private _addUrl() {
    const items = referenceList(this.value);
    const url = urlToAdd(this._draftUrl, items);
    if (url) this._emit([...items, url]);
    this._draftUrl = '';
  }

  private _remove(item: string) {
    this._emit(referenceList(this.value).filter((candidate) => candidate !== item));
  }

  override render() {
    const m = this._m;
    // The URLs: Nostr references come from the text and go with it
    const urls = referenceList(this.value).filter((item) => referenceTag(item)?.[0] === 'r');

    return html`
      <div class="container">
        <div class="row">
          <input
            class="str-input" part="input"
            type="url"
            .value=${this._draftUrl}
            placeholder=${m.placeholder}
            @input=${(e: Event) => {
              this._draftUrl = (e.target as HTMLInputElement).value;
            }}
            @keydown=${(e: KeyboardEvent) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                this._addUrl();
              }
            }}
          />
          <button type="button" class="str-button" part="button" @click=${this._addUrl} title=${m.addUrl}>
            ${m.addUrl}
          </button>
        </div>
        <div class="str-hint" part="hint">${m.hint}</div>
        <div class="list">
          ${urls.map(
            (url) => html`
              <div class="item str-card str-outlined" part="card">
                <a href=${url} target="_blank" rel="noopener">${url}</a>
                <button
                  type="button"
                  class="str-icon-button str-danger" part="button"
                  title=${m.removeUrl}
                  aria-label=${m.removeUrl}
                  @click=${() => this._remove(url)}
                >×</button>
              </div>
            `
          )}
        </div>
      </div>
    `;
  }
}
