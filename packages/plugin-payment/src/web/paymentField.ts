/**
 * <str-payment-view> and <str-payment-input>: the `payment` field. The view
 * shows each value as a card of its method: Lightning as <str-lightning> (its LNURL QR, invoices,
 * zaps), static methods (on-chain Bitcoin) as <str-payment-qr>, with the field's preset amounts
 * (`input?.amounts`). A page showing the field passes whose it is (`.author`, hex; also
 * `.recipient`) and what is zapped (`.address`), so a Lightning address on it can be zapped. The
 * cards are a grid; with `grid-items` they become items of the parent's grid. The input edits the
 * values, one box each ("Add" while `maxItems` allows), saying what it recognised.
 */

import { canAddItem } from '@stufftr/manifest/valueSchema';
import type { PostField } from '@stufftr/plugins/types';
import { StrElement, strStyles } from '@stufftr/ui/web';
import { html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { paymentTexts, presetAmounts } from '../core';
import { detectPayment } from '../methods';
import './lightning';
import { lightningStyles } from './lightningStyles';
import { DEFAULT_PAYMENT_MESSAGES, type PaymentMessages } from './paymentMessages';
import './paymentQr';

@customElement('str-payment-view')
export class StrPaymentView extends StrElement {
  static override styles = [...strStyles, lightningStyles];

  @property({ attribute: false }) value?: string | string[];
  @property({ attribute: false }) field?: PostField;
  /** Hex pubkey of whose the field is (the event's author, as views pass it) */
  @property({ attribute: false }) author?: string;
  /** The same as `author`, for pages that name the payee themselves */
  @property({ attribute: false }) recipient?: string;
  /** What is zapped besides the payee, e.g. the event's address */
  @property({ attribute: false }) address?: string;
  @property({ type: Boolean, attribute: 'private-context' }) privateContext = false;
  /** The cards are items of the parent's grid instead of a grid of their own */
  @property({ type: Boolean, reflect: true, attribute: 'grid-items' }) gridItems = false;
  @property({ attribute: false }) messages: Partial<PaymentMessages> = {};

  override render() {
    const values = paymentTexts(this.value);
    if (values.length === 0) return nothing;
    const amounts = presetAmounts(this.field);
    return html`<div class="lns">
      ${values.map((value) => {
        const detected = detectPayment(value);
        if (!detected) return nothing;
        if (detected.method.dynamic) {
          return html`<str-lightning
            .target=${detected.value}
            .recipient=${this.recipient ?? this.author}
            .address=${this.address}
            .amounts=${amounts}
            .privateContext=${this.privateContext}
            .messages=${this.messages}
            exportparts="card, button, input"
          ></str-lightning>`;
        }
        return html`<str-payment-qr
          .value=${detected.value}
          .amounts=${amounts}
          .messages=${this.messages}
          exportparts="card, button, input"
        ></str-payment-qr>`;
      })}
    </div>`;
  }
}

@customElement('str-payment-input')
export class StrPaymentInput extends StrElement {
  static override styles = [...strStyles, lightningStyles];

  @property({ attribute: false }) value?: string | string[];
  @property({ attribute: false }) field?: PostField;
  @property({ attribute: false }) messages: Partial<PaymentMessages> = {};

  /** Empty boxes the user added; the value has only the filled ones */
  @state() _blank = 0;

  get _m(): PaymentMessages {
    return { ...DEFAULT_PAYMENT_MESSAGES, ...this.messages };
  }

  get _rows(): string[] {
    const items = (Array.isArray(this.value) ? this.value : [this.value]).filter(
      (v): v is string => typeof v === 'string'
    );
    const rows = [...items, ...Array<string>(this._blank).fill('')];
    return rows.length > 0 ? rows : [''];
  }

  /** Stores each box in its method's form (a bare Bitcoin address as `bitcoin:…`) */
  _emit(rows: string[]): void {
    this._blank = rows.filter((r) => !r.trim()).length;
    const kept = rows
      .map((r) => r.trim())
      .filter(Boolean)
      .map((r) => detectPayment(r)?.value ?? r);
    // A list, also of one (#651)
    const value = kept.length === 0 ? undefined : kept;
    this.dispatchEvent(
      new CustomEvent('str-value-changed', { detail: { value }, bubbles: true, composed: true })
    );
  }

  _status(row: string) {
    const m = this._m;
    if (!row.trim()) return nothing;
    const detected = detectPayment(row);
    if (!detected)
      return html`<span class="str-field-error" part="error">${m.invalidPayment}</span>`;
    const name = m.methods[detected.method.id]?.name ?? detected.method.name;
    return html`<span class="str-hint">${m.detected(detected.method.icon, name)} ✓</span>`;
  }

  override render() {
    const m = this._m;
    const rows = this._rows;
    return html`<div class="ln-rows">
      ${rows.map((row, index) => {
        const invalid = row.trim() !== '' && !detectPayment(row);
        return html`<div>
          <div class="ln-row">
            <input
              class="str-input ${invalid ? 'str-invalid' : ''}"
              part="input"
              .value=${row}
              placeholder=${m.placeholder}
              aria-invalid=${invalid ? 'true' : 'false'}
              @change=${(e: Event) => {
                const next = [...rows];
                next[index] = (e.target as HTMLInputElement).value;
                this._emit(next);
              }}
            />
            ${
              rows.length > 1
                ? html`<button
                    type="button"
                    class="str-button str-small"
                    part="button"
                    @click=${() => this._emit(rows.filter((_, i) => i !== index))}
                  >
                    ${m.remove}
                  </button>`
                : nothing
            }
          </div>
          ${this._status(row)}
        </div>`;
      })}
      ${
        this.field && canAddItem(this.field, rows.length) && rows.every((row) => row.trim())
          ? html`<div>
              <button
                type="button"
                class="str-button str-small"
                part="button"
                @click=${() => {
                  this._blank += 1;
                }}
              >
                ${m.add}
              </button>
            </div>`
          : nothing
      }
    </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-payment-view': StrPaymentView;
    'str-payment-input': StrPaymentInput;
  }
}
