/**
 * <str-button>: the button primitive as an element, for places that draw elements from data (a
 * manifest's `StrButton`, #693): `label`, an `icon` (a name of the icons, or a short text),
 * `variant` (`filled`, `outlined`, `text`, or `icon`: only the icon, the label for readers), `disabled`. A press is a `click` on the element.
 * Part: `button`.
 */

import { html, nothing } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { iconOrText } from './icon';
import { StrElement } from './strElement';
import { strStyles } from './styles';

const VARIANT_CLASS = {
  filled: 'str-button str-filled',
  outlined: 'str-button str-outlined',
  text: 'str-button',
  icon: 'str-icon-button',
} as const;

@customElement('str-button')
export class StrButton extends StrElement {
  static override styles = [...strStyles];

  @property() label = '';
  @property() icon?: string;
  @property() variant: keyof typeof VARIANT_CLASS = 'filled';
  @property({ type: Boolean, reflect: true }) disabled = false;

  override render() {
    const isIcon = this.variant === 'icon';
    return html`<button
      type="button"
      class=${VARIANT_CLASS[this.variant] ?? 'str-button'}
      part="button"
      aria-label=${isIcon ? this.label : nothing}
      title=${isIcon ? this.label : nothing}
      ?disabled=${this.disabled}
      @click=${(event: Event) => {
        // A disabled element doesn't press
        if (this.disabled) event.stopPropagation();
      }}
    >
      ${this.icon ? iconOrText(this.icon) : nothing}${isIcon ? nothing : this.label}
    </button>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-button': StrButton;
  }
}
