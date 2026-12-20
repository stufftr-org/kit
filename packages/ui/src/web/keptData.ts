/**
 * <str-kept-data>: where the user keeps their data, page by page (#713, Q28): every choice they
 * made when asked (`keepChoices`), each with a switch: on, kept where the page proposed (synced to
 * their devices, in their settings for all apps, …); off, only on this device. Switching moves the
 * value (`setKeepChoice`). Apps place it in their settings. `.messages` (`KeptDataMessages`)
 * overrides its text. Parts: `content`, `label`, `hint`, `error`.
 */

import { html } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import {
  type KeepChoice,
  keepChoices,
  keepReach,
  onKeepChoicesChange,
  setKeepChoice,
} from '../keepConsent';
import { DEFAULT_KEPT_DATA_MESSAGES, type KeptDataMessages } from './keepPromptMessages';
import { keptDataStyles } from './keptDataStyles';
import { StrElement } from './strElement';
import { strStyles } from './styles';

export { DEFAULT_KEPT_DATA_MESSAGES, type KeptDataMessages } from './keepPromptMessages';

/** Where an entry is kept while its switch is on: a community's by its group */
const placeOf = (choice: KeepChoice, m: KeptDataMessages): string =>
  choice.group && keepReach(choice.target) === 'community'
    ? m.sharedWith(choice.group)
    : m.place[keepReach(choice.target)];

@customElement('str-kept-data')
export class StrKeptData extends StrElement {
  static override styles = [...strStyles, keptDataStyles];

  @property({ attribute: false }) messages?: Partial<KeptDataMessages>;

  @state() _choices: KeepChoice[] = keepChoices();
  @state() _error?: string;
  _stop?: () => void;

  get _m(): KeptDataMessages {
    return { ...DEFAULT_KEPT_DATA_MESSAGES, ...this.messages };
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this._choices = keepChoices();
    this._stop = onKeepChoicesChange(() => {
      this._choices = keepChoices();
    });
  }

  override disconnectedCallback(): void {
    this._stop?.();
    this._stop = undefined;
    super.disconnectedCallback();
  }

  async _switch(choice: KeepChoice, there: boolean): Promise<void> {
    const changed = await setKeepChoice(choice.key, there ? 'target' : 'device');
    this._error = changed.success ? undefined : changed.error.message;
    this._choices = keepChoices();
  }

  override render() {
    const m = this._m;
    return html`<fieldset part="content">
      <legend>${m.heading}</legend>
      ${
        this._choices.length === 0
          ? html`<p class="str-message" part="hint">${m.empty}</p>`
          : this._choices.map(
              (choice) => html`<label class="str-checkbox" part="label"
                ><input
                  type="checkbox"
                  .checked=${choice.keep === 'target'}
                  @change=${(e: Event) =>
                    void this._switch(choice, (e.target as HTMLInputElement).checked)}
                /><span
                  >${choice.label ?? m.unnamed(choice.key)}
                  <span class="place" part="hint">${placeOf(choice, m)}</span></span
                ></label
              >`
            )
      }
      ${this._error ? html`<p class="str-message str-error" part="error">${this._error}</p>` : ''}
    </fieldset>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-kept-data': StrKeptData;
  }
}
