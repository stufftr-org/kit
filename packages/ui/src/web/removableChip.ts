/**
 * <str-removable-chip>: a chip that can be removed, e.g. a filter, a picked person, a hashtag or a
 * staged file. Plain data: `label`, an optional `value` (shown as "label: value"), and `locked` to
 * hide the ×. Anything in its `start` slot (an avatar, a thumbnail) shows before the text. The ×
 * is named "Remove <text>" (`messages.remove`), or `removeLabel` when the caller has its own
 * wording. Fires `str-remove` (detail `{ label, value }`) when it's pressed; the caller removes the
 * chip. Parts: `chip`, `button` (the ×).
 */

import { html, nothing } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import {
  DEFAULT_REMOVABLE_CHIP_MESSAGES,
  type RemovableChipMessages,
} from './removableChipMessages';
import { removableChipStyles } from './removableChipStyles';
import { StrElement } from './strElement';
import { strStyles } from './styles';

export {
  DEFAULT_REMOVABLE_CHIP_MESSAGES,
  type RemovableChipMessages,
} from './removableChipMessages';

/** `str-remove`'s detail */
export interface RemovableChipRemove {
  label: string;
  value?: string;
}

@customElement('str-removable-chip')
export class StrRemovableChip extends StrElement {
  static override styles = [...strStyles, removableChipStyles];

  @property() label = '';
  @property() value?: string;
  /** Can't be removed: no × */
  @property({ type: Boolean }) locked = false;
  /** The ×'s accessible name instead of "Remove <text>" */
  @property({ attribute: 'remove-label' }) removeLabel?: string;
  @property({ attribute: false }) messages?: Partial<RemovableChipMessages>;

  get _text(): string {
    return this.value === undefined || this.value === ''
      ? this.label
      : `${this.label}: ${this.value}`;
  }

  _remove(): void {
    const detail: RemovableChipRemove = { label: this.label, value: this.value };
    this.dispatchEvent(new CustomEvent('str-remove', { detail, bubbles: true, composed: true }));
  }

  override render() {
    const m = { ...DEFAULT_REMOVABLE_CHIP_MESSAGES, ...this.messages };
    const hasValue = this.value !== undefined && this.value !== '';
    const name = this.removeLabel ?? m.remove(this._text);
    return html`<span class="str-chip" part="chip">
      <slot name="start"></slot>
      <span class="text"
        >${this.label}${hasValue ? `: ${this.value}` : nothing}</span
      >
      ${
        this.locked
          ? nothing
          : html`<button
            type="button"
            class="str-icon-button str-small"
            part="button"
            title=${name}
            aria-label=${name}
            @click=${() => this._remove()}
          >×</button>`
      }
    </span>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-removable-chip': StrRemovableChip;
  }
}
