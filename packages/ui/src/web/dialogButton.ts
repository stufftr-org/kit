/**
 * <str-dialog-button>: a button (`label`) that opens its children in a dialog (<str-dialog> with
 * `heading`), e.g. a support page behind "♥ Support" in a footer, or a page's details. The
 * children are in the page from the start (hidden while closed); `open` opens it from code. Fires
 * `str-open` when it opens and `close` when it closes. `note`: a line beside the button until it
 * opens again, e.g. what became of the form inside. `variant`: the button's look (`tonal`
 * default, `filled`, `outlined`, `text`). Parts: `button`, `dialog`, `header`, `hint`.
 */

import { css, html } from 'lit';
import { customElement, property, query } from 'lit/decorators.js';
import './dialog';
import type { StrDialog } from './dialog';
import { StrElement } from './strElement';
import { strStyles } from './styles';

@customElement('str-dialog-button')
export class StrDialogButton extends StrElement {
  static override styles = [
    ...strStyles,
    css`
      :host {
        display: inline-block;
      }
      str-dialog::part(dialog) {
        width: min(44rem, 100vw - 2rem);
      }
    `,
  ];

  @property() label = '';
  @property() heading = '';
  @property() variant: 'tonal' | 'filled' | 'outlined' | 'text' = 'tonal';

  /** A line beside the button, gone when it opens */
  @property() note = '';

  @query('str-dialog') _dialog?: StrDialog;

  /** Opens the dialog */
  open(): void {
    this.note = '';
    this._dialog?.showModal();
    this.dispatchEvent(new Event('str-open'));
  }

  close(): void {
    this._dialog?.close();
  }

  override render() {
    return html`<button
        type="button"
        class="str-button str-${this.variant}"
        part="button"
        @click=${() => this.open()}
      >
        ${this.label}
      </button>
      <span class="str-hint" part="hint" role="status">${this.note}</span>
      <str-dialog
        heading=${this.heading || this.label}
        backdrop-close
        exportparts="dialog, header"
        @close=${() => this.dispatchEvent(new Event('close'))}
      >
        <slot></slot>
      </str-dialog>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-dialog-button': StrDialogButton;
  }
}
