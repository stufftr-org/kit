/**
 * @stufftr/plugin-hashtag - <str-hashtag-input>
 *
 * Chip-style hashtag editor with inline text input, remove buttons,
 * batch entry (comma/space separated), and optional suggestions.
 *
 * Accepts .value (string[]) and .field (PostField).
 * Dispatches 'str-value-changed' with { detail: { value: string[] } }.
 */

import type { PostField } from '@stufftr/plugins/types';
import { StrElement, strStyles } from '@stufftr/ui/web';
import '@stufftr/ui/web/removable-chip';
import { html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { type HashtagPluginConfig, maxTags, normalizeTag } from '../core';
import { hashtagInputStyles } from './inputStyles';

@customElement('str-hashtag-input')
export class StrHashtagInput extends StrElement {
  static override styles = [...strStyles, hashtagInputStyles];

  @property({ type: Object })
  value: string[] | string = [];

  @property({ type: Object })
  field: PostField | null = null;

  @state() private inputValue = '';

  // Accept defensive coercion because external prefill/runtime code may pass strings.
  private get tags(): string[] {
    if (Array.isArray(this.value)) {
      return this.value.filter((t): t is string => typeof t === 'string');
    }
    if (typeof this.value === 'string') {
      return this.value
        .split(/[\s,]+/)
        .map(normalizeTag)
        .filter((t: string) => t.length > 0);
    }
    return [];
  }

  private get config(): HashtagPluginConfig {
    return (this.field?.input as HashtagPluginConfig) || {};
  }

  private get maxTags(): number {
    return maxTags(this.field);
  }

  private get suggestions(): string[] {
    return (this.config.suggestions ?? []).filter((s) => !this.tags.includes(s));
  }

  private emitValue(tags: string[]) {
    this.value = tags;
    this.dispatchEvent(
      new CustomEvent('str-value-changed', {
        detail: { value: tags },
        bubbles: true,
        composed: true,
      })
    );
  }

  private addTags(raw: string) {
    const currentTags = this.tags;
    const newTags = raw
      .split(/[,\s]+/)
      .map(normalizeTag)
      .filter((t) => t.length > 0 && !currentTags.includes(t));

    if (newTags.length === 0) return;
    if (currentTags.length + newTags.length > this.maxTags) return;

    this.emitValue([...currentTags, ...newTags]);
    this.inputValue = '';
  }

  private removeTag(tag: string) {
    this.emitValue(this.tags.filter((t) => t !== tag));
  }

  private handleKeydown(e: KeyboardEvent) {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      this.addTags(this.inputValue);
    }
    if (e.key === 'Backspace' && this.inputValue === '' && this.tags.length > 0) {
      this.emitValue(this.tags.slice(0, -1));
    }
  }

  private handleBlur() {
    if (this.inputValue.trim()) {
      this.addTags(this.inputValue);
    }
  }

  private focusInput() {
    this.shadowRoot?.querySelector<HTMLInputElement>('.inline-input')?.focus();
  }

  override render() {
    const tags = this.tags;

    return html`
      <div class="container">
        <div class="chip-box" @click=${this.focusInput}>
          ${tags.map(
            (tag) => html`
              <str-removable-chip
                class="chip"
                label=${`#${tag}`}
                exportparts="chip,button"
                @str-remove=${() => this.removeTag(tag)}
              ></str-removable-chip>
            `
          )}
          ${
            tags.length < this.maxTags
              ? html`
                <input
                  class="inline-input"
                  type="text"
                  placeholder=${tags.length === 0 ? 'Add hashtags…' : ''}
                  .value=${this.inputValue}
                  @input=${(e: Event) => {
                    this.inputValue = (e.target as HTMLInputElement).value;
                  }}
                  @keydown=${this.handleKeydown}
                  @blur=${this.handleBlur}
                />
              `
              : nothing
          }
        </div>

        ${
          this.suggestions.length > 0
            ? html`
              <div class="suggestions">
                ${this.suggestions.map(
                  (s) => html`
                    <button
                      type="button"
                      class="str-chip" part="chip"
                      @click=${() => this.addTags(s)}
                    >
                      #${s}
                    </button>
                  `
                )}
              </div>
            `
            : nothing
        }

        <div class="str-hint" part="hint">
          Press Enter or comma to add.${
            (this.config.extractFrom ?? this.field?.attachTo) && this.config.autoExtract !== false
              ? ' #hashtags in your post content are auto-included.'
              : ''
          }
        </div>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-hashtag-input': StrHashtagInput;
  }
}
