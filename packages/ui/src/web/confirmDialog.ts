/**
 * <str-confirm-dialog>: asks before an action (<str-dialog> with a `message`, Cancel and the
 * primary action). `heading`, `message`, `confirm-label` and `cancel-label` (defaults from
 * `messages`), `variant="danger"` for an action that destroys something. Its children show below
 * the message (e.g. an error). Fires `str-confirm` on the primary action (it stays open: the
 * caller closes it, e.g. after the action ran) and `str-cancel` when it closes otherwise (Cancel,
 * Close, Escape; detail `{ button }`: true when Cancel closed it, false for Close or Escape). While `busy` the primary action is disabled and says `busy-label`; `done` shows
 * only the message, without the buttons (e.g. what the action did). Parts: `dialog`, `header`,
 * `content`, `actions`, `button`, `primary`.
 */

import { html, nothing, type PropertyValues } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import './dialog';
import {
  type ConfirmDialogMessages,
  DEFAULT_CONFIRM_DIALOG_MESSAGES,
} from './confirmDialogMessages';
import { confirmDialogStyles } from './confirmDialogStyles';
import { StrElement } from './strElement';
import { strStyles } from './styles';

export {
  type ConfirmDialogMessages,
  DEFAULT_CONFIRM_DIALOG_MESSAGES,
} from './confirmDialogMessages';

@customElement('str-confirm-dialog')
export class StrConfirmDialog extends StrElement {
  static override styles = [...strStyles, confirmDialogStyles];

  @property() heading = '';
  @property() message = '';
  @property({ attribute: 'confirm-label' }) confirmLabel?: string;
  @property({ attribute: 'cancel-label' }) cancelLabel?: string;
  @property() variant: 'default' | 'danger' = 'default';
  @property({ type: Boolean, reflect: true }) open = false;
  /** The action runs: the primary button is disabled */
  @property({ type: Boolean }) busy = false;
  /** The primary button's text while `busy` */
  @property({ attribute: 'busy-label' }) busyLabel?: string;
  /** Shows only the message, without the buttons */
  @property({ type: Boolean }) done = false;
  @property({ attribute: false }) messages?: Partial<ConfirmDialogMessages>;

  /** The primary action was chosen since it opened: closing then isn't a cancel */
  _confirmed = false;
  /** The Cancel button closed it (not Close or Escape) */
  _cancelButton = false;

  get _m(): ConfirmDialogMessages {
    return { ...DEFAULT_CONFIRM_DIALOG_MESSAGES, ...this.messages };
  }

  showModal(): void {
    this.open = true;
  }

  close(): void {
    this.open = false;
  }

  override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has('open') && this.open) {
      this._confirmed = false;
      this._cancelButton = false;
    }
  }

  _confirm(): void {
    this._confirmed = true;
    this.dispatchEvent(new CustomEvent('str-confirm', { bubbles: true, composed: true }));
  }

  _onClose(): void {
    this.open = false;
    if (this._confirmed) return;
    const detail = { button: this._cancelButton };
    this.dispatchEvent(new CustomEvent('str-cancel', { detail, bubbles: true, composed: true }));
  }

  _cancel(): void {
    this._cancelButton = true;
    this.close();
  }

  override render() {
    const m = this._m;
    const primary = this.busy
      ? (this.busyLabel ?? this.confirmLabel ?? m.confirm)
      : (this.confirmLabel ?? m.confirm);
    return html`<str-dialog
      exportparts="dialog, header"
      heading=${this.heading}
      .open=${this.open}
      .messages=${{ close: m.close }}
      @close=${() => this._onClose()}
    >
      <p class="message" part="content" role="status">${this.message}</p>
      <slot></slot>
      ${
        this.done
          ? nothing
          : html`<div class="str-dialog-actions" part="actions">
              <button type="button" class="str-button" part="button" @click=${() => this._cancel()}>
                ${this.cancelLabel ?? m.cancel}
              </button>
              <button
                type="button"
                class="str-button str-filled ${this.variant === 'danger' ? 'str-danger' : ''}"
                part="button primary"
                ?disabled=${this.busy}
                @click=${() => this._confirm()}
              >
                ${primary}
              </button>
            </div>`
      }
    </str-dialog>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-confirm-dialog': StrConfirmDialog;
  }
}
