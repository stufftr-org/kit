/**
 * <str-map-settings>: the user's own map servers and Google key (#530), e.g. for a settings page or
 * in a `<str-dialog>`. Kept on this device, or in the store the app gave (`keepMapSettingsIn`),
 * and used by every map at once. Fires `str-map-settings-saved`. Parts: `input`, `button`.
 */

import { StrElement, strStyles } from '@stufftr/ui/web';
import { html, nothing, unsafeCSS } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { mapCss } from '../browser/mapCss';
import { currentMapSettings, saveMapSettings } from '../browser/userSettings';
import { DEFAULT_MAP_MESSAGES, type MapMessages } from '../mapMessages';
import {
  invalidMapSettings,
  mapKeysNeeded,
  splitMapKeys,
  type UserMapSettings,
} from '../mapSettings';

type TextSetting = Exclude<keyof UserMapSettings, 'googleSearch'>;
const GOOGLE_CHOICES = ['off', 'session', 'always'] as const;

@customElement('str-map-settings')
export class StrMapSettings extends StrElement {
  static override styles = [...strStyles, unsafeCSS(mapCss)];

  @property({ attribute: false }) messages?: Partial<MapMessages>;
  @state() _settings: UserMapSettings = {};
  @state() _invalid: readonly string[] = [];
  @state() _saved = false;

  get _m(): MapMessages {
    return { ...DEFAULT_MAP_MESSAGES, ...this.messages };
  }

  override connectedCallback(): void {
    super.connectedCallback();
    void currentMapSettings().then((settings) => {
      this._settings = settings;
    });
  }

  _set(change: UserMapSettings): void {
    this._settings = { ...this._settings, ...change };
    this._saved = false;
  }

  async _save(event: Event): Promise<void> {
    event.preventDefault();
    this._settings = splitMapKeys(this._settings);
    this._invalid = invalidMapSettings(this._settings);
    if (this._invalid.length > 0) return;
    await saveMapSettings(this._settings);
    this._saved = true;
    this.dispatchEvent(
      new CustomEvent('str-map-settings-saved', { bubbles: true, composed: true })
    );
  }

  _renderText(name: TextSetting, hint?: string) {
    const invalid = this._invalid.includes(name);
    const secret = name.endsWith('Key');
    return html`<div class="str-field">
      <label class="str-label" for=${name}>${this._m[name]}</label>
      <input
        id=${name}
        class="str-input"
        part="input"
        type=${secret ? 'password' : 'text'}
        autocomplete="off"
        spellcheck="false"
        aria-invalid=${invalid ? 'true' : nothing}
        aria-describedby=${hint || invalid ? `${name}-hint` : nothing}
        .value=${this._settings[name] ?? ''}
        @input=${(e: Event) => this._set({ [name]: (e.target as HTMLInputElement).value })}
      />
      ${
        invalid
          ? html`<span class="str-field-error" id="${name}-hint">${secret ? this._m.missingKey : this._m.invalidUrl}</span>`
          : hint
            ? html`<span class="str-hint" id="${name}-hint">${hint}</span>`
            : nothing
      }
    </div>`;
  }

  override render() {
    const m = this._m;
    const google = this._settings.googleSearch ?? 'off';
    const needed = mapKeysNeeded(this._settings);
    const key = (name: (typeof needed)[number]) =>
      needed.includes(name) ? this._renderText(name) : nothing;
    return html`<form class="str-map-settings" @submit=${this._save}>
      <p class="str-hint">${m.settingsHint}</p>
      ${this._renderText('tilesUrl', m.tilesHint)} ${key('tilesKey')}
      ${this._renderText('nominatimUrl')} ${key('nominatimKey')}
      ${this._renderText('overpassUrl')} ${key('overpassKey')}
      ${this._renderText('googleApiKey', m.googleKeyHint)}
      <div class="str-field">
        <label class="str-label" for="googleSearch">${m.googleSearch}</label>
        <select id="googleSearch" class="str-input" part="input"
          @change=${(e: Event) => this._set({ googleSearch: (e.target as HTMLSelectElement).value as 'off' })}>
          ${GOOGLE_CHOICES.map(
            (choice) =>
              html`<option value=${choice} ?selected=${choice === google}>${m.googleSearchOptions[choice]}</option>`
          )}
        </select>
      </div>
      <div>
        <button class="str-button str-filled" part="button primary">${m.save}</button>
        <span role="status">${this._saved ? m.saved : nothing}</span>
      </div>
    </form>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-map-settings': StrMapSettings;
  }
}
