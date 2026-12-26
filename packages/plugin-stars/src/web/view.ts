/**
 * @stufftr/plugin-stars - <str-stars-view>
 *
 * Read-only star rating display as a Lit web component.
 * Shows stars visually plus a [value]/[max] text indicator so
 * it works across rating systems (5-star, 10-point, percentage, etc.).
 *
 * Accepts .value (number) and .field (PostField).
 */

import type { PostField } from '@stufftr/plugins/types';
import { StrElement, strStyles } from '@stufftr/ui/web';
import { css, html } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { starsRange } from '../core';

@customElement('str-stars-view')
export class StrStarsView extends StrElement {
  static override styles = [
    ...strStyles,
    css`
    :host {
      display: inline-flex;
      align-items: center;
      gap: 0.25rem;
    }

    .stars {
      display: inline-flex;
      gap: 0.0625rem;
    }

    .star {
      font-size: var(--str-text-xl);
      line-height: 1;
    }

    .active {
      color: var(--str-color-rating);
    }

    .inactive {
      color: var(--str-color-outline-variant);
    }

    .rating-text {
      font-size: var(--str-text-md);
      color: var(--str-color-on-surface-variant);
      margin-left: 0.25rem;
    }
  `,
  ];

  @property({ type: Number })
  value = 0;

  @property({ type: Object })
  field: PostField | null = null;

  override render() {
    const max = starsRange(this.field).max;
    const rating = typeof this.value === 'number' ? this.value : 0;
    const stars = [];

    for (let i = 1; i <= max; i++) {
      const active = i <= rating;
      stars.push(
        html`<span class="star ${active ? 'active' : 'inactive'}"
          >${active ? '★' : '☆'}</span
        >`
      );
    }

    return html`
      <span class="stars">${stars}</span>
      <span class="rating-text">${rating}/${max}</span>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-stars-view': StrStarsView;
  }
}
