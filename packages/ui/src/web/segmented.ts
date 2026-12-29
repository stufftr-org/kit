/**
 * <str-segmented>: one of a few options as a row of buttons (the selected one `aria-pressed`), e.g.
 * a view or a theme. Plain data: `options` ({ value, label }) and `value` (default the first
 * option's); `label` names the group for screen readers. Above `SEGMENTED_MAX` options, or while
 * the buttons' labels don't fit the width it has, it is a select instead (UI finding 4.2 on #691):
 * one rule for every use. Fires `str-segmented-change` (detail `{ value }`) when the user picks
 * another option. Parts: `container`, `button` (each option), `input` (the select).
 */

import { html, nothing } from 'lit';
import { customElement, property, query, state } from 'lit/decorators.js';
import { segmentedStyles } from './segmentedStyles';
import { StrElement } from './strElement';
import { strStyles } from './styles';

export interface SegmentedOption {
  value: string;
  label: string;
}

/** Up to this many options are buttons; more are a select */
export const SEGMENTED_MAX = 4;

@customElement('str-segmented')
export class StrSegmented extends StrElement {
  static override styles = [...strStyles, segmentedStyles];

  @property({ attribute: false }) options: readonly SegmentedOption[] = [];
  @property() value = '';
  /** The group's accessible name */
  @property() label = '';
  /** The buttons fit the width it has (measured while it is shown) */
  @state() _fits = true;
  /** The buttons' row at its own width, out of the flow: what they need */
  @query('.measure') _measure?: HTMLElement;
  _observer?: ResizeObserver;

  /** The selected option's value: `value` if it is one, else the first */
  get _selected(): string {
    const known = this.options.some((option) => option.value === this.value);
    return known ? this.value : (this.options[0]?.value ?? '');
  }

  get _asSelect(): boolean {
    return this.options.length > SEGMENTED_MAX || !this._fits;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    if (typeof ResizeObserver === 'undefined') return;
    this._observer = new ResizeObserver(() => this._measureFit());
    if (this.parentElement) this._observer.observe(this.parentElement);
  }

  override disconnectedCallback(): void {
    this._observer?.disconnect();
    super.disconnectedCallback();
  }

  override updated(): void {
    this._measureFit();
  }

  /** Whether the buttons need no more than the width its container gives it */
  _measureFit(): void {
    const needed = this._measure?.getBoundingClientRect().width ?? 0;
    const available = this.parentElement?.getBoundingClientRect().width ?? 0;
    const fits = needed === 0 || available === 0 || needed <= available;
    if (fits !== this._fits) this._fits = fits;
  }

  _pick(value: string): void {
    if (value === this._selected) return;
    this.value = value;
    this.dispatchEvent(
      new CustomEvent('str-segmented-change', { detail: { value }, bubbles: true, composed: true })
    );
  }

  _buttons(selected: string) {
    return html`<div
      class="str-segmented"
      part="container"
      role="group"
      aria-label=${this.label || nothing}
    >
      ${this.options.map(
        (option) => html`<button
          type="button"
          class="str-segment"
          part="button"
          aria-pressed=${option.value === selected ? 'true' : 'false'}
          @click=${() => this._pick(option.value)}
        >
          ${option.label}
        </button>`
      )}
    </div>`;
  }

  /** The buttons' row as text at its own width, out of the flow, never seen: what they need */
  _measureRow(selected: string) {
    return html`<div class="measuring" aria-hidden="true"><div class="str-segmented measure">
      ${this.options.map(
        (option) =>
          html`<span class="str-segment" aria-pressed=${option.value === selected ? 'true' : 'false'}
            >${option.label}</span
          >`
      )}
    </div></div>`;
  }

  override render() {
    const selected = this._selected;
    const measure = this.options.length <= SEGMENTED_MAX ? this._measureRow(selected) : nothing;
    if (!this._asSelect) return html`${this._buttons(selected)}${measure}`;
    return html`<select
        class="str-input"
        part="input"
        aria-label=${this.label || nothing}
        .value=${selected}
        @change=${(e: Event) => this._pick((e.target as HTMLSelectElement).value)}
      >
        ${this.options.map(
          (option) =>
            html`<option value=${option.value} ?selected=${option.value === selected}>
              ${option.label}
            </option>`
        )}
      </select>${measure}`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-segmented': StrSegmented;
  }
}
