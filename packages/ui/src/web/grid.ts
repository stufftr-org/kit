/**
 * <str-grid>: its children side by side in responsive columns, each drawn as a card (the
 * `str-card` primitive, given to each child), e.g. the ways to pay and the links of a support page
 * (`StrGrid`, Q10 on #698). Columns are as wide as fits (at least about 16rem each, one on a
 * phone); the cards in a row take its height.
 */

import { css, html } from 'lit';
import { customElement } from 'lit/decorators.js';
import { strClass } from '../names';
import { StrElement } from './strElement';

@customElement('str-grid')
export class StrGrid extends StrElement {
  static override styles = css`
    :host {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(min(16rem, 100%), 1fr));
      gap: var(--str-space-4);
      align-items: stretch;
    }
    ::slotted(*) {
      min-width: 0;
    }
  `;

  /** Each child is a card: the primitive's class, styled where the children are (the page's styles) */
  _cards(): void {
    for (const child of this.children) child.classList.add(strClass.card);
  }

  override firstUpdated(): void {
    this._cards();
  }

  override render() {
    return html`<slot @slotchange=${() => this._cards()}></slot>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-grid': StrGrid;
  }
}
