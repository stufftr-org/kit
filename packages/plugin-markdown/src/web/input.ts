/**
 * @stufftr/plugin-markdown - <str-markdown-input>: the long text field.
 *
 * The formatting toolbar (`<str-markdown-toolbar>`, and all emoji) over the visual editor
 * (`<str-markdown-wysiwyg>`, the text as readers see it), with a switch to the Markdown editor
 * (`<str-markdown-live>`, the signs shown faint); the field's `defaultMode` chooses the first. The
 * value is Markdown in both. Accepts `.value` (string), `.field` (PostField) and `.messages`;
 * fires `str-value-changed` with `{ detail: { value } }`.
 */

import type { PostField } from '@stufftr/plugins/types';
import { StrElement, strStyles } from '@stufftr/ui/web';
import '@stufftr/ui/web/emoji-button';
import type { EmojiPick } from '@stufftr/ui/web/emoji-picker';
import '@stufftr/ui/web/segmented';
import { html } from 'lit';
import { customElement, property, query, state } from 'lit/decorators.js';
import type { MarkdownPluginConfig } from '../core';
import type { MarkdownFormat } from '../format';
import { DEFAULT_MARKDOWN_INPUT_MESSAGES, type MarkdownInputMessages } from './inputMessages';
import { markdownInputStyles } from './inputStyles';
import type { StrMarkdownLive } from './live';
import type { StrMarkdownWysiwyg } from './wysiwyg';
import './live';
import './toolbar';
import './wysiwyg';

type EditorMode = 'wysiwyg' | 'raw';

@customElement('str-markdown-input')
export class StrMarkdownInput extends StrElement {
  static override styles = [...strStyles, markdownInputStyles];

  /** Composers pass `undefined` for an empty field */
  @property({ type: String }) value: string | undefined = '';
  @property({ type: Object }) field: PostField | null = null;
  @property({ attribute: false }) messages?: Partial<MarkdownInputMessages>;

  /** Until the user switches: the field's `defaultMode` */
  @state() _mode?: EditorMode;
  @query('.editor') _editor?: StrMarkdownWysiwyg | StrMarkdownLive;

  get _config(): MarkdownPluginConfig {
    return (this.field?.input as MarkdownPluginConfig) || {};
  }

  get _current(): EditorMode {
    return this._mode ?? this._config.defaultMode ?? 'wysiwyg';
  }

  _onInput(e: Event): void {
    const value = (e.currentTarget as StrMarkdownWysiwyg | StrMarkdownLive).value;
    if (value === (this.value ?? '')) return;
    this.value = value;
    this.dispatchEvent(
      new CustomEvent('str-value-changed', { detail: { value }, bubbles: true, composed: true })
    );
  }

  _switch(mode: EditorMode): void {
    this._mode = mode;
  }

  override render() {
    const m = { ...DEFAULT_MARKDOWN_INPUT_MESSAGES, ...this.messages };
    const text = this.value ?? '';
    const editor = {
      label: this.field?.metadata?.label ?? '',
      placeholder: this.field?.metadata?.placeholder ?? m.placeholder,
      style: `--str-markdown-input-min-height:${this._config.minHeight ?? 200}px`,
    };
    const onInput = (e: Event) => this._onInput(e);
    return html`<div class="container" part="card">
      <div class="toolbar">
        <str-markdown-toolbar
          .messages=${m.toolbar}
          @markdown-format=${(e: CustomEvent<MarkdownFormat>) => this._editor?.format(e.detail)}
        ></str-markdown-toolbar>
        <str-emoji-button
          exportparts="button, menu"
          @str-emoji=${(e: CustomEvent<EmojiPick>) => this._editor?.insert(e.detail.emoji)}
        ></str-emoji-button>
        <span class="toolbar-spacer"></span>
        <str-segmented
          exportparts="button"
          .options=${[{ value: 'wysiwyg', label: m.visual }, { value: 'raw', label: m.markdown }]}
          value=${this._current}
          @str-segmented-change=${(e: CustomEvent<{ value: string }>) =>
            this._switch(e.detail.value === 'raw' ? 'raw' : 'wysiwyg')}
        ></str-segmented>
      </div>
      ${
        this._current === 'wysiwyg'
          ? html`<str-markdown-wysiwyg
              class="editor"
              style=${editor.style}
              label=${editor.label}
              placeholder=${editor.placeholder}
              .value=${text}
              .messages=${m.editor}
              @input=${onInput}
            ></str-markdown-wysiwyg>`
          : html`<str-markdown-live
              class="editor"
              style=${editor.style}
              label=${editor.label}
              placeholder=${editor.placeholder}
              .value=${text}
              @input=${onInput}
            ></str-markdown-live>`
      }
      <div class="footer">${m.length(text.length)}</div>
    </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-markdown-input': StrMarkdownInput;
  }
}
