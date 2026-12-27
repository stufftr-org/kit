/**
 * <str-post-destination>: where a post goes: everyone (the relays), or one of the page's private
 * spaces (`addSpace`). Shows nothing while there are none. Fires `destination-change` with the
 * space's id ('' for everyone). Parts: `container`, `label`, `input`.
 */

import { StrElement, strStyles } from '@stufftr/ui/web';
import { html, nothing } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { onSpacesChange, postSpaces } from '../private/spaces';
import { DEFAULT_SPACES_MESSAGES, type SpacesMessages } from './spacesMessages';

@customElement('str-post-destination')
export class NostrPostDestination extends StrElement {
  static override styles = [...strStyles];

  /** The chosen space's id; '' is everyone */
  @property() value = '';
  @property({ attribute: false }) messages: Partial<SpacesMessages> = {};

  _stop?: () => void;

  override connectedCallback(): void {
    super.connectedCallback();
    this._stop = onSpacesChange(() => this.requestUpdate());
  }

  override disconnectedCallback(): void {
    this._stop?.();
    super.disconnectedCallback();
  }

  _choose(value: string): void {
    this.value = value;
    this.dispatchEvent(new CustomEvent('destination-change', { detail: value }));
  }

  override render() {
    const m = { ...DEFAULT_SPACES_MESSAGES, ...this.messages };
    const writable = postSpaces();
    if (writable.length === 0) return nothing;
    return html`<label class="str-field" part="container">
      <span class="str-label" part="label">${m.publishTo}</span>
      <select
        class="str-input"
        part="input"
        @change=${(e: Event) => this._choose((e.target as HTMLSelectElement).value)}
      >
        <option value="" ?selected=${!this.value}>${m.everyone}</option>
        ${writable.map(
          (s) => html`<option value=${s.id} ?selected=${s.id === this.value}>${s.name}</option>`
        )}
      </select>
    </label>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-post-destination': NostrPostDestination;
  }
}
