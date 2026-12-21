/**
 * <str-kept-place>: where a page's community values go (Q37 on #713), like a post's "Publish to":
 * "Shared with: <group>", a picker when group spaces with keepers are open here, else where they
 * stay ("Your private space", "Only on this device"). `value` is the chosen space's id ('' for no
 * group); fires `str-kept-place-change` with `{ space?: { id, name } }`. Parts: `container`,
 * `label`, `input`.
 */

import { StrElement, strStyles } from '@stufftr/ui/web';
import { html } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { onKeepersChange } from '../keep';
import { keptFallback, keptPlaces } from '../keptPlaces';
import { DEFAULT_KEPT_PLACE_MESSAGES, type KeptPlaceMessages } from './keptPlaceMessages';
import { keptPlaceStyles } from './keptPlaceStyles';

export interface KeptPlaceChange {
  space?: { id: string; name: string };
}

@customElement('str-kept-place')
export class StrKeptPlace extends StrElement {
  static override styles = [...strStyles, keptPlaceStyles];

  /** The chosen group space's id; '' keeps values without a group */
  @property() value = '';
  @property({ attribute: false }) messages: Partial<KeptPlaceMessages> = {};

  _stop?: () => void;

  override connectedCallback(): void {
    super.connectedCallback();
    this._stop = onKeepersChange(() => this.requestUpdate());
  }

  override disconnectedCallback(): void {
    this._stop?.();
    super.disconnectedCallback();
  }

  _choose(id: string): void {
    this.value = id;
    const place = keptPlaces().find((p) => p.id === id);
    const detail: KeptPlaceChange = place ? { space: { id: place.id, name: place.name } } : {};
    this.dispatchEvent(new CustomEvent('str-kept-place-change', { detail }));
  }

  override render() {
    const m = { ...DEFAULT_KEPT_PLACE_MESSAGES, ...this.messages };
    const places = keptPlaces();
    const fallback = keptFallback() === 'private' ? m.privateSpace : m.onlyDevice;
    const chosen = places.some((p) => p.id === this.value) ? this.value : '';
    if (places.length === 0) {
      return html`<p class="place" part="container">
        <span part="label">${m.sharedWith}:</span> <span>${fallback}</span>
      </p>`;
    }
    return html`<label class="place" part="container">
      <span part="label">${m.sharedWith}:</span>
      <select
        class="str-input"
        part="input"
        @change=${(e: Event) => this._choose((e.target as HTMLSelectElement).value)}
      >
        ${places.map(
          (p) => html`<option value=${p.id} ?selected=${p.id === chosen}>${p.name}</option>`
        )}
        <option value="" ?selected=${chosen === ''}>${fallback}</option>
      </select>
    </label>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-kept-place': StrKeptPlace;
  }
  interface HTMLElementEventMap {
    'str-kept-place-change': CustomEvent<KeptPlaceChange>;
  }
}
