/**
 * @stufftr/plugin-markdown - <str-markdown-view>
 *
 * Read-only rendered markdown display: the text as safe HTML (`renderMarkdown`: raw HTML
 * shown as text, no script links), so text from anyone can be shown.
 *
 * Accepts .value (markdown string) and .field (PostField).
 */

import type { PostField } from '@stufftr/plugins/types';
import { StrElement, strStyles } from '@stufftr/ui/web';
import { css, html } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { unsafeHTML } from 'lit/directives/unsafe-html.js';
import { renderMarkdown } from '../render';

@customElement('str-markdown-view')
export class StrMarkdownView extends StrElement {
  static override styles = [
    ...strStyles,
    css`
    :host {
      display: block;
    }

    .markdown-view {
      line-height: 1.7;
      color: var(--str-color-on-surface);
      font-size: var(--str-text-md);
    }

    .markdown-view h1 {
      font-size: var(--str-text-2xl);
      margin: 1rem 0 0.5rem;
      font-weight: 700;
    }

    .markdown-view h2 {
      font-size: var(--str-text-xl);
      margin: 1rem 0 0.5rem;
      font-weight: 600;
    }

    .markdown-view h3 {
      font-size: var(--str-text-xl);
      margin: 0.75rem 0 0.5rem;
      font-weight: 600;
    }

    .markdown-view strong {
      font-weight: 700;
    }

    .markdown-view em {
      font-style: italic;
    }

    .markdown-view s {
      text-decoration: line-through;
    }

    .markdown-view code {
      background: var(--str-color-surface-container);
      padding: 2px 5px;
      border-radius: var(--str-radius-xs);
      font-family: var(--str-font-family-mono);
      font-size: 0.875em;
    }

    /* As the str-code primitive: readable in both themes */
    .markdown-view pre {
      background: var(--str-color-surface-container);
      color: var(--str-color-on-surface);
      border: 1px solid var(--str-color-outline-variant);
      padding: 0.75rem 1rem;
      border-radius: var(--str-radius-sm);
      overflow-x: auto;
      font-family: var(--str-font-family-mono);
      font-size: var(--str-text-md);
      line-height: 1.5;
    }

    .markdown-view pre code {
      background: none;
      padding: 0;
      color: inherit;
    }

    .markdown-view blockquote {
      border-left: 3px solid var(--str-color-outline-variant);
      padding-left: 0.75rem;
      margin: 0.5rem 0;
      color: var(--str-color-on-surface-variant);
      font-style: italic;
    }

    .markdown-view a {
      color: var(--str-color-primary);
      text-decoration: underline;
    }

    .markdown-view a:hover {
      color: var(--str-color-primary);
    }

    .markdown-view img {
      max-width: 100%;
      border-radius: var(--str-radius-sm);
    }

    .markdown-view hr {
      border: none;
      border-top: 1px solid var(--str-color-outline-variant);
      margin: 1rem 0;
    }

    .markdown-view ul,
    .markdown-view ol {
      padding-left: 1.5rem;
      margin: 0.5rem 0;
    }

    .markdown-view li {
      margin: 0.25rem 0;
    }

    .empty {
      font-size: var(--str-text-md);
      color: var(--str-color-on-surface-variant);
      font-style: italic;
    }

  `,
  ];

  @property({ type: String })
  value = '';

  @property({ type: Object })
  field: PostField | null = null;

  override render() {
    if (!this.value) {
      return html`<span class="empty">No content</span>`;
    }

    return html`
      <div class="markdown-view">${unsafeHTML(renderMarkdown(this.value))}</div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-markdown-view': StrMarkdownView;
  }
}
