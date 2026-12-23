/**
 * <str-dialog>: a modal dialog with a title (`heading`), a Close button and its content (the
 * element's children). Open it with the `open` property (or attribute), `showModal()` or by
 * rendering it with `open`; it closes on Close, Escape, `close()`, and with `backdrop-close` on
 * a click outside it (a press that began inside, e.g. selecting text, doesn't count). It fires
 * `close` when it closes. With `side` it is a panel at the window's end, over its whole height, and
 * on a phone a page. The `start` slot is before the title, e.g. a button to go back. Parts: `dialog`, `header`, `button`; size it with `::part(dialog)`.
 */

import { css, html } from 'lit';
import { customElement, property, query } from 'lit/decorators.js';
import { DEFAULT_DIALOG_MESSAGES, type DialogMessages } from './dialogMessages';
import { StrElement } from './strElement';
import { strStyles } from './styles';

export { DEFAULT_DIALOG_MESSAGES, type DialogMessages } from './dialogMessages';

/** Whether a pointer at (x, y) is outside the element's box (on the backdrop) */
const outside = (el: Element, x: number, y: number): boolean => {
  const r = el.getBoundingClientRect();
  return x < r.left || x > r.right || y < r.top || y > r.bottom;
};

@customElement('str-dialog')
export class StrDialog extends StrElement {
  static override styles = [
    ...strStyles,
    css`
      dialog.side {
        width: min(26rem, 100vw);
        max-width: none;
        height: 100dvh;
        max-height: none;
        margin-block: 0;
        margin-inline: auto 0;
        border-radius: 0;
      }
      dialog.side[open] {
        display: flex;
        flex-direction: column;
      }
      dialog.side .str-dialog-body {
        flex: 1;
        overscroll-behavior: contain;
      }
      @media (max-width: 40rem) {
        dialog.side {
          width: 100vw;
        }
      }
    `,
  ];

  @property() heading = '';
  @property({ type: Boolean, reflect: true }) open = false;
  /** Close on a click outside the dialog */
  @property({ type: Boolean, attribute: 'backdrop-close' }) backdropClose = false;
  /** A panel at the window's end; on a phone a page */
  @property({ type: Boolean, reflect: true }) side = false;
  @property({ attribute: false }) messages?: Partial<DialogMessages>;

  @query('dialog') _dialog?: HTMLDialogElement;
  /** The last press began on the backdrop */
  _pressedOutside = false;

  get _m(): DialogMessages {
    return { ...DEFAULT_DIALOG_MESSAGES, ...this.messages };
  }

  showModal(): void {
    this.open = true;
  }

  close(): void {
    this.open = false;
  }

  override updated(): void {
    const dialog = this._dialog;
    if (!dialog) return;
    if (this.open && !dialog.open) dialog.showModal();
    else if (!this.open && dialog.open) dialog.close();
  }

  _onClose(): void {
    if (this._dialog?.open) return; // opened again before the event came
    this.open = false;
    this.dispatchEvent(new Event('close'));
  }

  _onPointerDown(e: PointerEvent): void {
    this._pressedOutside = e.target === this._dialog && outside(this._dialog, e.clientX, e.clientY);
  }

  _onClick(e: MouseEvent): void {
    const dialog = this._dialog;
    const pressed = this._pressedOutside;
    this._pressedOutside = false;
    if (!this.backdropClose || !pressed || !dialog || e.target !== dialog) return;
    if (outside(dialog, e.clientX, e.clientY)) this.close();
  }

  override render() {
    return html`<dialog
      class="str-dialog ${this.side ? 'side' : ''}"
      part="dialog"
      aria-label=${this.heading}
      @close=${() => this._onClose()}
      @pointerdown=${(e: PointerEvent) => this._onPointerDown(e)}
      @click=${(e: MouseEvent) => this._onClick(e)}
    >
      <div class="str-dialog-header" part="header">
        <slot name="start"></slot>
        <h2 class="str-dialog-title">${this.heading}</h2>
        <button type="button" class="str-button str-text" part="button" @click=${() => this.close()}>
          ${this._m.close}
        </button>
      </div>
      <div class="str-dialog-body"><slot></slot></div>
    </dialog>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-dialog': StrDialog;
  }
}
