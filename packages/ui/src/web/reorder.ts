/**
 * <str-reorder>: ↑ ↓ ✕ for one item of a list (UI finding 3 on #691): move it up, down or
 * remove it. `first` and `last` disable ↑ and ↓; `removable="false"` leaves ✕ out. `item` names
 * the item for screen readers ("Move up: Row 2"). Fires `str-move` with `{ by: -1 | 1 }` and
 * `str-remove`; the caller changes its list. Parts: `button`.
 */

import { html, nothing } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { icon } from './icon';
import { DEFAULT_REORDER_MESSAGES, type ReorderMessages } from './reorderMessages';
import { reorderStyles } from './reorderStyles';
import { StrElement } from './strElement';
import { strStyles } from './styles';

export { DEFAULT_REORDER_MESSAGES, type ReorderMessages } from './reorderMessages';

@customElement('str-reorder')
export class StrReorder extends StrElement {
  static override styles = [...strStyles, reorderStyles];

  @property({ type: Boolean }) first = false;
  @property({ type: Boolean }) last = false;
  /** Whether ✕ shows */
  @property({ converter: (value) => value !== 'false' }) removable = true;
  /** The item's name, for the buttons' accessible names */
  @property() item = '';
  @property({ attribute: false }) messages?: Partial<ReorderMessages>;

  override render() {
    const m = { ...DEFAULT_REORDER_MESSAGES, ...this.messages };
    const button = (name: 'up' | 'down' | 'close', label: string, off: boolean, fire: () => void) =>
      html`<button
        type="button"
        class="str-icon-button ${name}"
        part="button"
        title=${label}
        aria-label=${this.item ? `${label}: ${this.item}` : label}
        ?disabled=${off}
        @click=${fire}
      >${icon(name)}</button>`;
    const move = (by: -1 | 1) => () =>
      this.dispatchEvent(
        new CustomEvent('str-move', { detail: { by }, bubbles: true, composed: true })
      );
    return html`${button('up', m.moveUp, this.first, move(-1))}
      ${button('down', m.moveDown, this.last, move(1))}
      ${
        this.removable
          ? button('close', m.remove, false, () =>
              this.dispatchEvent(new CustomEvent('str-remove', { bubbles: true, composed: true }))
            )
          : nothing
      }`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-reorder': StrReorder;
  }
}
