/**
 * <str-split-button>: one action with its options (#721), e.g. "Publish" with ▾ for publish at,
 * save as draft and where it goes. The main part fires `str-press`; ▾ opens a
 * `<str-menu-button>` menu of the children in the `menu` slot (`str-menu-item` buttons, which
 * handle their own clicks). `label` is the action's text; `disabled` disables both parts. Parts:
 * `button` (also `primary` on the action), `menu`.
 */

import { html } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import './menuButton';
import { DEFAULT_SPLIT_BUTTON_MESSAGES, type SplitButtonMessages } from './splitButtonMessages';
import { splitButtonStyles } from './splitButtonStyles';
import { StrElement } from './strElement';
import { strStyles } from './styles';

export { DEFAULT_SPLIT_BUTTON_MESSAGES, type SplitButtonMessages } from './splitButtonMessages';

@customElement('str-split-button')
export class StrSplitButton extends StrElement {
  static override styles = [...strStyles, splitButtonStyles];

  /** The action's text */
  @property() label = '';
  @property({ type: Boolean, reflect: true }) disabled = false;
  @property({ attribute: false }) messages?: Partial<SplitButtonMessages>;

  override render() {
    const m = { ...DEFAULT_SPLIT_BUTTON_MESSAGES, ...this.messages };
    return html`<button
        type="button"
        class="action str-button str-filled"
        part="button primary"
        ?disabled=${this.disabled}
        @click=${() => this.dispatchEvent(new CustomEvent('str-press'))}
      >
        ${this.label}
      </button>
      <str-menu-button
        icon="▾"
        label=${m.options}
        exportparts="button, menu"
        ?inert=${this.disabled}
      >
        <slot name="menu"></slot>
      </str-menu-button>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-split-button': StrSplitButton;
  }
  interface HTMLElementEventMap {
    'str-press': CustomEvent<undefined>;
  }
}
