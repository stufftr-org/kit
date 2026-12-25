/**
 * <str-kept-data>: where the user keeps their data, page by page (#713, Q28): the values in
 * `.items` (plain data), each with a switch: on, kept where the page proposed (synced to their
 * devices, in their settings for all apps, …); off, only on this device. A switch fires
 * `str-kept-change` (`{ key, on }`); `.error` shows why one failed. `<str-kept-settings>` of
 * `@stufftr/local/web/keep` fills it with the user's choices and moves the values. `.messages`
 * (`KeptDataMessages`) overrides its text. Parts: `content`, `label`, `hint`, `error`.
 */

import { html } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { live } from 'lit/directives/live.js';
import {
  DEFAULT_KEPT_DATA_MESSAGES,
  type KeepPromptReach,
  type KeptDataMessages,
} from './keepPromptMessages';
import { keptDataStyles } from './keptDataStyles';
import { StrElement } from './strElement';
import { strStyles } from './styles';

export { DEFAULT_KEPT_DATA_MESSAGES, type KeptDataMessages } from './keepPromptMessages';

/** One value the user chose where to keep */
export interface KeptDataItem {
  key: string;
  label?: string;
  /** Kept where the page proposed (on), else on this device only */
  on: boolean;
  /** Who it reaches there */
  reach: KeepPromptReach;
  /** A community's group, when it is shared with one */
  group?: string;
}

/** Where an entry is kept while its switch is on: a community's by its group */
const placeOf = (item: KeptDataItem, m: KeptDataMessages): string =>
  item.group && item.reach === 'community' ? m.sharedWith(item.group) : m.place[item.reach];

@customElement('str-kept-data')
export class StrKeptData extends StrElement {
  static override styles = [...strStyles, keptDataStyles];

  @property({ attribute: false }) messages?: Partial<KeptDataMessages>;
  /** The values and where each is kept */
  @property({ attribute: false }) items: readonly KeptDataItem[] = [];
  /** Why the last switch failed, shown under the list */
  @property() error?: string;

  get _m(): KeptDataMessages {
    return { ...DEFAULT_KEPT_DATA_MESSAGES, ...this.messages };
  }

  _switch(item: KeptDataItem, on: boolean): void {
    this.dispatchEvent(
      new CustomEvent('str-kept-change', {
        detail: { key: item.key, on },
        bubbles: true,
        composed: true,
      })
    );
  }

  override render() {
    const m = this._m;
    return html`<fieldset part="content">
      <legend>${m.heading}</legend>
      ${
        this.items.length === 0
          ? html`<p class="str-message" part="hint">${m.empty}</p>`
          : this.items.map(
              (item) => html`<label class="str-checkbox" part="label"
                ><input
                  type="checkbox"
                  .checked=${live(item.on)}
                  @change=${(e: Event) => this._switch(item, (e.target as HTMLInputElement).checked)}
                /><span
                  >${item.label ?? m.unnamed(item.key)}
                  <span class="place" part="hint">${placeOf(item, m)}</span></span
                ></label
              >`
            )
      }
      ${this.error ? html`<p class="str-message str-error" part="error">${this.error}</p>` : ''}
    </fieldset>`;
  }
}

declare global {
  interface HTMLElementEventMap {
    'str-kept-change': CustomEvent<{ key: string; on: boolean }>;
  }
  interface HTMLElementTagNameMap {
    'str-kept-data': StrKeptData;
  }
}
