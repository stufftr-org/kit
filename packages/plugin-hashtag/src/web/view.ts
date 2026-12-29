/**
 * @stufftr/plugin-hashtag - <str-hashtag-view>
 *
 * Read-only hashtag pill display.
 * Accepts .value (string[]) and .field (PostField).
 */

import type { PostField } from '@stufftr/plugins/types';
import { StrElement, strStyles } from '@stufftr/ui/web';
import { css, html, nothing } from 'lit';
import { customElement, property } from 'lit/decorators.js';

@customElement('str-hashtag-view')
export class StrHashtagView extends StrElement {
  static override styles = [
    ...strStyles,
    css`
    :host {
      display: block;
    }
    .tags {
      display: inline-flex;
      flex-wrap: wrap;
      gap: 0.375rem;
      align-items: center;
      max-width: 100%;
    }
    .tag {
      border-color: transparent;
      background: var(--str-color-tertiary-container);
      color: var(--str-color-on-tertiary-container);
    }
  `,
  ];

  @property({ type: Array })
  value: string[] = [];

  @property({ type: Object })
  field: PostField | null = null;

  override render() {
    const tags = Array.isArray(this.value) ? this.value : [];
    if (tags.length === 0) return nothing;

    return html`<div class="tags">${tags.map((tag) => html`<span class="tag str-chip" part="chip">#${tag}</span>`)}</div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-hashtag-view': StrHashtagView;
  }
}
