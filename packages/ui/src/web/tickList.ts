/**
 * <str-tick-list>: a few things to agree to, each a tickbox with what it means (a description,
 * e.g. what happens while it's unticked), under an optional `label`. Plain data: `items`
 * ({ id, label, description?, checked, disabled? }); fires `change` (detail: { id, checked });
 * with the next `items` each box shows its `checked` again, e.g. after a change that failed.
 * Laid out like `<str-choice-list>`.
 */

import { html, nothing } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { live } from 'lit/directives/live.js';
import { choiceListStyles } from './dropZoneStyles';
import { StrElement } from './strElement';
import { strStyles } from './styles';

export interface TickItem {
  id: string;
  label: string;
  description?: string;
  checked: boolean;
  /** Can't be changed here (e.g. required) */
  disabled?: boolean;
}

@customElement('str-tick-list')
export class StrTickList extends StrElement {
  static override styles = [...strStyles, choiceListStyles];

  @property() label = '';
  @property({ attribute: false }) items: readonly TickItem[] = [];

  _tick(id: string, checked: boolean): void {
    this.dispatchEvent(
      new CustomEvent('change', { detail: { id, checked }, bubbles: true, composed: true })
    );
  }

  override render() {
    if (this.items.length === 0) return nothing;
    return html`<fieldset part="card">
      ${this.label ? html`<legend>${this.label}</legend>` : nothing}
      ${this.items.map(
        (item) => html`<label class="option">
          <input
            type="checkbox"
            part="input"
            .checked=${live(item.checked)}
            ?disabled=${item.disabled}
            @change=${(e: Event) => this._tick(item.id, (e.target as HTMLInputElement).checked)}
          />
          <span>${item.label}</span>
          ${item.description ? html`<span class="description">${item.description}</span>` : nothing}
        </label>`
      )}
    </fieldset>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-tick-list': StrTickList;
  }
}
