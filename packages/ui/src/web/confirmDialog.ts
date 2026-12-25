/**
 * <str-confirm-dialog>: asks before an action (<str-dialog> with a `message`, Cancel and the
 * primary action). `heading`, `message`, `confirm-label` and `cancel-label` (defaults from
 * `messages`), `variant="danger"` for an action that destroys something. Its children show below
 * the message (e.g. an error). Fires `str-confirm` on the primary action (it stays open: the
 * caller closes it, e.g. after the action ran) and `str-cancel` when it closes otherwise (Cancel,
 * Close, Escape; detail `{ button }`: true when Cancel closed it, false for Close or Escape). While `busy` the primary action is disabled and says `busy-label`; `done` shows
 * only the message, without the buttons (e.g. what the action did). No parts (review on #705): it
 * asks the user to agree, and a theme from anyone styles parts, also ones given on by the elements
 * around it, so it could hide what is asked or which button does what; it follows the theme's
 * tokens (colors, shape, font) like the rest.
 */

import { html, nothing } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { StrAskDialog } from './askDialog';
import { confirmDialogStyles } from './confirmDialogStyles';
import { strStyles } from './styles';

export {
  type ConfirmDialogMessages,
  DEFAULT_CONFIRM_DIALOG_MESSAGES,
} from './confirmDialogMessages';

@customElement('str-confirm-dialog')
export class StrConfirmDialog extends StrAskDialog {
  static override styles = [...strStyles, confirmDialogStyles];

  @property() message = '';
  @property() variant: 'default' | 'danger' = 'default';
  /** The action runs: the primary button is disabled */
  @property({ type: Boolean }) busy = false;
  /** The primary button's text while `busy` */
  @property({ attribute: 'busy-label' }) busyLabel?: string;
  /** Shows only the message, without the buttons */
  @property({ type: Boolean }) done = false;

  /** The Cancel button closed it (not Close or Escape) */
  _cancelButton = false;

  override _opened(): void {
    super._opened();
    this._cancelButton = false;
  }

  _confirm(): void {
    this._answer('str-confirm');
  }

  override _cancelDetail(): unknown {
    return { button: this._cancelButton };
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
    return this._dialog(html`<p class="message" role="status">${this.message}</p>
      <slot></slot>
      ${
        this.done
          ? nothing
          : html`<div class="str-dialog-actions">
              <button type="button" class="str-button" @click=${() => this._cancel()}>
                ${this.cancelLabel ?? m.cancel}
              </button>
              <button
                type="button"
                class="str-button str-filled ${this.variant === 'danger' ? 'str-danger' : ''}"
                ?disabled=${this.busy}
                @click=${() => this._confirm()}
              >
                ${primary}
              </button>
            </div>`
      }`);
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-confirm-dialog': StrConfirmDialog;
  }
}
