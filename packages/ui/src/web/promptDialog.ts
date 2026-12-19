/**
 * <str-prompt-dialog>: asks for one value (<str-dialog> with a `heading`, one text input, Cancel
 * and the primary action). The input: `label`, `hint`, `value` (where it starts), `placeholder`,
 * `required`. Fires `str-submit` (detail `{ value }`) on the primary action or Enter (it stays
 * open: the caller closes it) and `str-cancel` when it closes otherwise (Cancel, Close, Escape).
 * `confirm-label` and `cancel-label` name the buttons (defaults from `messages`). Parts: `dialog`,
 * `header`, `label`, `input`, `hint`, `actions`, `button`, `primary`.
 */

import { html, nothing, type PropertyValues } from 'lit';
import { customElement, property, query } from 'lit/decorators.js';
import { live } from 'lit/directives/live.js';
import './dialog';
import { DEFAULT_PROMPT_DIALOG_MESSAGES, type PromptDialogMessages } from './promptDialogMessages';
import { promptDialogStyles } from './promptDialogStyles';
import { StrElement } from './strElement';
import { strStyles } from './styles';

export { DEFAULT_PROMPT_DIALOG_MESSAGES, type PromptDialogMessages } from './promptDialogMessages';

@customElement('str-prompt-dialog')
export class StrPromptDialog extends StrElement {
  static override styles = [...strStyles, promptDialogStyles];

  @property() heading = '';
  @property() label = '';
  @property() hint = '';
  @property() value = '';
  @property() placeholder = '';
  @property({ type: Boolean }) required = false;
  @property({ attribute: 'confirm-label' }) confirmLabel?: string;
  @property({ attribute: 'cancel-label' }) cancelLabel?: string;
  @property({ type: Boolean, reflect: true }) open = false;
  @property({ attribute: false }) messages?: Partial<PromptDialogMessages>;

  @query('input') _input?: HTMLInputElement;
  /** A value was submitted since it opened: closing then isn't a cancel */
  _submitted = false;

  get _m(): PromptDialogMessages {
    return { ...DEFAULT_PROMPT_DIALOG_MESSAGES, ...this.messages };
  }

  showModal(): void {
    this.open = true;
  }

  close(): void {
    this.open = false;
  }

  override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has('open') && this.open) this._submitted = false;
  }

  _submit(e: SubmitEvent): void {
    e.preventDefault();
    const value = this._input?.value ?? this.value;
    this.value = value;
    this._submitted = true;
    this.dispatchEvent(
      new CustomEvent('str-submit', { detail: { value }, bubbles: true, composed: true })
    );
  }

  _onClose(): void {
    this.open = false;
    if (this._submitted) return;
    this.dispatchEvent(new CustomEvent('str-cancel', { bubbles: true, composed: true }));
  }

  override render() {
    const m = this._m;
    return html`<str-dialog
      exportparts="dialog, header"
      heading=${this.heading}
      .open=${this.open}
      .messages=${{ close: m.close }}
      @close=${() => this._onClose()}
    >
      <form @submit=${(e: SubmitEvent) => this._submit(e)}>
        <label class="str-field">
          <span class="str-label" part="label">${this.label || this.heading}</span>
          <input
            class="str-input"
            part="input"
            .value=${live(this.value)}
            placeholder=${this.placeholder || nothing}
            ?required=${this.required}
          />
          ${this.hint ? html`<span class="str-hint" part="hint">${this.hint}</span>` : nothing}
        </label>
        <div class="str-dialog-actions" part="actions">
          <button type="button" class="str-button" part="button" @click=${() => this.close()}>
            ${this.cancelLabel ?? m.cancel}
          </button>
          <button type="submit" class="str-button str-filled" part="button primary">
            ${this.confirmLabel ?? m.confirm}
          </button>
        </div>
      </form>
    </str-dialog>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-prompt-dialog': StrPromptDialog;
  }
}
