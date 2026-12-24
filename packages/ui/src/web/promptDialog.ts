/**
 * <str-prompt-dialog>: asks for one value (<str-dialog> with a `heading`, one text input, Cancel
 * and the primary action). The input: `label`, `hint`, `value` (where it starts), `placeholder`,
 * `required`. Fires `str-submit` (detail `{ value }`) on the primary action or Enter (it stays
 * open: the caller closes it) and `str-cancel` when it closes otherwise (Cancel, Close, Escape).
 * What is inside the element shows below the input, e.g. a `<str-tick-list>`.
 * `confirm-label` and `cancel-label` name the buttons (defaults from `messages`). Parts: `dialog`,
 * `header`, `label`, `input`, `hint`, `actions`, `button`, `primary`.
 */

import { html, nothing } from 'lit';
import { customElement, property, query } from 'lit/decorators.js';
import { live } from 'lit/directives/live.js';
import { StrAskDialog } from './askDialog';
import {
  type ConfirmDialogMessages,
  DEFAULT_CONFIRM_DIALOG_MESSAGES,
} from './confirmDialogMessages';
import { promptDialogStyles } from './confirmDialogStyles';
import { strStyles } from './styles';

/** User-facing text of <str-prompt-dialog>: the same as <str-confirm-dialog>'s */
export type PromptDialogMessages = ConfirmDialogMessages;
export const DEFAULT_PROMPT_DIALOG_MESSAGES: PromptDialogMessages = DEFAULT_CONFIRM_DIALOG_MESSAGES;

@customElement('str-prompt-dialog')
export class StrPromptDialog extends StrAskDialog {
  static override styles = [...strStyles, promptDialogStyles];

  @property() label = '';
  @property() hint = '';
  @property() value = '';
  @property() placeholder = '';
  @property({ type: Boolean }) required = false;

  @query('input') _input?: HTMLInputElement;

  _submit(e: SubmitEvent): void {
    e.preventDefault();
    const value = this._input?.value ?? this.value;
    this.value = value;
    this._answer('str-submit', { value });
  }

  override render() {
    const m = this._m;
    return this._dialog(
      html`<form @submit=${(e: SubmitEvent) => this._submit(e)}>
      <label class="str-field">
        <span class="str-label" part="label">${this.label || this.heading}</span>
        <input
          class="str-input"
          part="input"
          .value=${live(this.value)}
          @input=${(e: Event) => {
            // Another property may change while the user types
            this.value = (e.target as HTMLInputElement).value;
          }}
          placeholder=${this.placeholder || nothing}
          ?required=${this.required}
        />
        ${this.hint ? html`<span class="str-hint" part="hint">${this.hint}</span>` : nothing}
      </label>
      <slot></slot>
      <div class="str-dialog-actions" part="actions">
        <button type="button" class="str-button" part="button" @click=${() => this.close()}>
          ${this.cancelLabel ?? m.cancel}
        </button>
        <button type="submit" class="str-button str-filled" part="button primary">
          ${this.confirmLabel ?? m.confirm}
        </button>
      </div>
    </form>`,
      'dialog, header'
    );
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-prompt-dialog': StrPromptDialog;
  }
}
