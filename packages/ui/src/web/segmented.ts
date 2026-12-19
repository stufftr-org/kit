/**
 * <str-segmented>: one of a few options as a row of buttons (the selected one `aria-pressed`), e.g.
 * a view or a theme. Plain data: `options` ({ value, label }) and `value` (default the first
 * option's); `label` names the group for screen readers. Fires `str-segmented-change` (detail
 * `{ value }`) when the user picks another option. Parts: `container`, `button` (each option).
 */

import { html, nothing } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { segmentedStyles } from './segmentedStyles';
import { StrElement } from './strElement';
import { strStyles } from './styles';

export interface SegmentedOption {
  value: string;
  label: string;
}

@customElement('str-segmented')
export class StrSegmented extends StrElement {
  static override styles = [...strStyles, segmentedStyles];

  @property({ attribute: false }) options: readonly SegmentedOption[] = [];
  @property() value = '';
  /** The group's accessible name */
  @property() label = '';

  /** The selected option's value: `value` if it is one, else the first */
  get _selected(): string {
    const known = this.options.some((option) => option.value === this.value);
    return known ? this.value : (this.options[0]?.value ?? '');
  }

  _pick(value: string): void {
    if (value === this._selected) return;
    this.value = value;
    this.dispatchEvent(
      new CustomEvent('str-segmented-change', { detail: { value }, bubbles: true, composed: true })
    );
  }

  override render() {
    const selected = this._selected;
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
}

declare global {
  interface HTMLElementTagNameMap {
    'str-segmented': StrSegmented;
  }
}
