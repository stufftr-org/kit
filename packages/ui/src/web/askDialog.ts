/**
 * What <str-confirm-dialog> and <str-prompt-dialog> share (not an element of its own): a
 * <str-dialog> that asks, opened with `open`, `showModal()` and `close()`, with Cancel and a
 * primary action named by `confirm-label` and `cancel-label` (defaults from `messages`). Once the
 * caller has its answer (`_answer()`) closing isn't a cancel; otherwise it fires `str-cancel`.
 */

import { html, nothing, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import './dialog';
import {
  type ConfirmDialogMessages,
  DEFAULT_CONFIRM_DIALOG_MESSAGES,
} from './confirmDialogMessages';
import { StrElement } from './strElement';

export class StrAskDialog extends StrElement {
  @property() heading = '';
  @property({ attribute: 'confirm-label' }) confirmLabel?: string;
  @property({ attribute: 'cancel-label' }) cancelLabel?: string;
  @property({ type: Boolean, reflect: true }) open = false;
  @property({ attribute: false }) messages?: Partial<ConfirmDialogMessages>;

  /** The answer was given since it opened: closing then isn't a cancel */
  _answered = false;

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
    if (changed.has('open') && this.open) this._opened();
  }

  /** Resets what was answered when it opens */
  _opened(): void {
    this._answered = false;
  }

  /** Fires the answer (`str-confirm`, `str-submit`); closing then isn't a cancel */
  _answer(type: string, detail?: unknown): void {
    this._answered = true;
    this.dispatchEvent(new CustomEvent(type, { detail, bubbles: true, composed: true }));
  }

  /** The detail of `str-cancel` */
  _cancelDetail(): unknown {
    return undefined;
  }

  _onClose(): void {
    this.open = false;
    if (this._answered) return;
    const detail = this._cancelDetail();
    this.dispatchEvent(new CustomEvent('str-cancel', { detail, bubbles: true, composed: true }));
  }

  /**
   * The <str-dialog> around `content`; `parts`: its parts given on (`dialog, header`), none for
   * a dialog that asks the user to agree (see `<str-confirm-dialog>`)
   */
  _dialog(content: TemplateResult, parts = ''): TemplateResult {
    return html`<str-dialog
      exportparts=${parts || nothing}
      heading=${this.heading}
      .open=${this.open}
      .messages=${{ close: this._m.close }}
      @close=${() => this._onClose()}
    >
      ${content}
    </str-dialog>`;
  }
}
