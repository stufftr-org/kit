/**
 * @stufftr/plugin-markdown - <str-markdown-input>: the long text field.
 *
 * The formatting toolbar (`<str-markdown-toolbar>`) over the visual editor
 * (`<str-markdown-wysiwyg>`, the text as readers see it), with a switch to the Markdown editor
 * (`<str-markdown-live>`, the signs shown faint); the field's `defaultMode` chooses the first. The
 * value is Markdown in both. Accepts `.value` (string), `.field` (PostField) and `.messages`;
 * fires `str-value-changed` with `{ detail: { value } }`.
 */

import type { PostField } from '@stufftr/plugins/types';
import { StrElement, strStyles } from '@stufftr/ui/web';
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

  _modeButton(mode: EditorMode, label: string) {
    return html`<button
      type="button"
      class="str-segment"
      part="button"
      aria-pressed=${this._current === mode}
      @click=${() => this._switch(mode)}
    >
      ${label}
    </button>`;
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
        <span class="toolbar-spacer"></span>
        <div class="str-segmented" role="group">
          ${this._modeButton('wysiwyg', m.visual)} ${this._modeButton('raw', m.markdown)}
        </div>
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
