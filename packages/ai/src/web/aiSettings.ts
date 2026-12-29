/**
 * <str-ai-settings>: which AI the user has, its key with how to get one, and where they are kept
 * (`<str-store-settings>`, once the app keeps them with `keepAiKeysIn`), e.g. for a settings page.
 * The "Fill with AI" dialog uses the same. Fires `str-ai-settings-saved`. Parts: `input`, `button`
 */

import { onStoresChange, storeGroups } from '@stufftr/local';
import '@stufftr/local/web/storeSettings';
import { strExportParts } from '@stufftr/ui';
import { StrElement, strStyles } from '@stufftr/ui/web';
import { css, html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { type AiFillMessages, DEFAULT_AI_FILL_MESSAGES } from '../aiFillMessages';
import { aiFillStyles } from '../aiFillStyles';
import { type AiSettingsMessages, DEFAULT_AI_SETTINGS_MESSAGES } from '../aiSettingsMessages';
import {
  onAiKeysChange,
  rememberedKey,
  rememberedProvider,
  rememberKey,
  rememberProvider,
} from '../browser';
import { aiProvider } from '../index';
import { renderKey, renderProviders } from './aiFillParts';

const AI_STORES = 'services/ai';

@customElement('str-ai-settings')
export class StrAiSettings extends StrElement {
  static override styles = [
    ...strStyles,
    aiFillStyles,
    css`
      :host {
        display: grid;
        gap: var(--str-space-4);
      }
    `,
  ];

  @property({ attribute: false }) messages?: Partial<AiFillMessages & AiSettingsMessages>;

  @state() _providerId = '';
  /** As typed; undefined: the one that is kept */
  @state() _typed?: string | undefined;
  @state() _saved = false;
  _stops: (() => void)[] = [];

  get _m(): AiFillMessages & AiSettingsMessages {
    return { ...DEFAULT_AI_FILL_MESSAGES, ...DEFAULT_AI_SETTINGS_MESSAGES, ...this.messages };
  }

  override connectedCallback(): void {
    super.connectedCallback();
    const update = () => this.requestUpdate();
    // Another device's key arrived, or the app says now where they are kept
    this._stops = [onAiKeysChange(update), onStoresChange(update)];
  }

  override disconnectedCallback(): void {
    for (const stop of this._stops.splice(0)) stop();
    super.disconnectedCallback();
  }

  _pick(id: string): void {
    this._providerId = id;
    this._typed = undefined;
    this._saved = false;
    rememberProvider(id);
  }

  _save(event: Event, providerId: string): void {
    event.preventDefault();
    rememberProvider(providerId);
    if (this._typed !== undefined) rememberKey(providerId, this._typed.trim());
    this._typed = undefined;
    this._saved = true;
    this.dispatchEvent(new CustomEvent('str-ai-settings-saved', { bubbles: true, composed: true }));
  }

  override render() {
    const m = this._m;
    const provider = aiProvider(this._providerId || rememberedProvider());
    if (!provider) return html`<p class="str-message">${m.noProvider}</p>`;
    const key = this._typed ?? rememberedKey(provider.id);
    const type = (typed: string) => {
      this._typed = typed;
      this._saved = false;
    };
    return html`<form @submit=${(e: Event) => this._save(e, provider.id)}>
        <p class="str-hint">${m.settingsHint}</p>
        ${renderProviders(provider.id, (id) => this._pick(id), m)}
        ${renderKey(provider, key, type, m)}
        <div class="row">
          <button type="submit" class="str-button str-filled" part="button primary">
            ${m.save}
          </button>
          <span role="status">${this._saved ? m.saved : nothing}</span>
        </div>
      </form>
      ${
        storeGroups(AI_STORES).length > 0
          ? html`<str-store-settings
              no-heading
              of=${AI_STORES}
              exportparts=${strExportParts}
            ></str-store-settings>`
          : nothing
      }`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-ai-settings': StrAiSettings;
  }
}
