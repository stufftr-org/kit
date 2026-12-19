/**
 * <str-button>: the button primitive as an element, for places that draw elements from data (a
 * manifest's `StrButton`, #693): `label`, an `icon` (a name of the icons, or a short text),
 * `variant` (`filled`, `outlined`, `text`), `disabled`. A press is a `click` on the element.
 * Part: `button`.
 */

import { html, nothing } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { iconOrText } from './icon';
import { StrElement } from './strElement';
import { strStyles } from './styles';

const VARIANT_CLASS = { filled: 'str-filled', outlined: 'str-outlined', text: '' } as const;

@customElement('str-button')
export class StrButton extends StrElement {
  static override styles = [...strStyles];

  @property() label = '';
  @property() icon?: string;
  @property() variant: keyof typeof VARIANT_CLASS = 'filled';
  @property({ type: Boolean, reflect: true }) disabled = false;

  override render() {
    return html`<button
      type="button"
      class="str-button ${VARIANT_CLASS[this.variant] ?? ''}"
      part="button"
      ?disabled=${this.disabled}
      @click=${(event: Event) => {
        // A disabled element doesn't press
        if (this.disabled) event.stopPropagation();
      }}
    >
      ${this.icon ? iconOrText(this.icon) : nothing}${this.label}
    </button>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-button': StrButton;
  }
}
