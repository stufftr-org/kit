/**
 * <str-ai-fill>: fills the composer's form from text (and an image) with an AI the user picks,
 * with their own key. Opened from the composer's "⋯" menu (the `ai-fill` action at
 * `composer-menu`); its `composer` gets the result as its form (`restart(prefill)`), for the user
 * to check before publishing. Logic: `fillWithAi` of `@stufftr/ai`.
 */

import type { NostrPostManifest } from '@stufftr/manifest/types';
import { StrElement, strStyles } from '@stufftr/ui/web';
import { html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { type AiFillMessages, DEFAULT_AI_FILL_MESSAGES } from '../aiFillMessages';
import { aiFillStyles } from '../aiFillStyles';
import { imageOfFile, rememberedKey, rememberKey } from '../browser';
import { type AiProvider, aiProvider, aiProviders, fillWithAi } from '../index';

/** The composer it fills (a composed `StrPost`'s menu gives this) */
export interface FillableComposer {
  manifest?: unknown;
  restart: (prefill?: Record<string, unknown>) => void;
}

const inputValue = (e: Event): string => (e.target as HTMLInputElement).value;

@customElement('str-ai-fill')
export class StrAiFill extends StrElement {
  static override styles = [...strStyles, aiFillStyles];

  @property({ attribute: false }) composer?: FillableComposer;
  /** The form to fill when there's no composer's */
  @property({ attribute: false }) manifest?: NostrPostManifest;
  /** Fields never filled, besides the manifest's `ai-fill` declarations */
  @property({ attribute: false }) exclude: string[] = [];
  @property({ attribute: false }) messages: Partial<AiFillMessages> = {};

  @state() _providerId = aiProvider()?.id ?? '';
  @state() _key = rememberedKey(this._providerId);
  @state() _remember = this._key !== '';
  @state() _text = '';
  @state() _image?: File;
  @state() _status = '';
  @state() _error = '';
  @state() _busy = false;

  get _m(): AiFillMessages {
    return { ...DEFAULT_AI_FILL_MESSAGES, ...this.messages };
  }

  _pick(id: string): void {
    this._providerId = id;
    this._key = rememberedKey(id);
    this._remember = this._key !== '';
  }

  async _fill(e: Event): Promise<void> {
    e.preventDefault();
    const provider = aiProvider(this._providerId);
    const manifest = (this.composer?.manifest as NostrPostManifest | undefined) ?? this.manifest;
    if (!provider || !manifest) return;
    if (!this._key) {
      this._error = this._m.noKey;
      return;
    }
    rememberKey(provider.id, this._remember ? this._key : undefined);
    this._busy = true;
    this._error = '';
    this._status = this._m.asking(provider.name);
    try {
      const image = this._image ? await imageOfFile(this._image) : undefined;
      const filled = await fillWithAi(manifest, {
        provider,
        apiKey: this._key,
        text: this._text,
        exclude: this.exclude,
        onStatus: (status) => {
          this._status = status;
        },
        ...(image ? { image } : {}),
      });
      if (!filled.success) throw filled.error;
      this.composer?.restart(filled.data.formData);
      const done = { bubbles: true, composed: true };
      this.dispatchEvent(new CustomEvent('str-ai-filled', { detail: filled.data, ...done }));
      this.dispatchEvent(new CustomEvent('str-action-done', done));
    } catch (error) {
      this._error = error instanceof Error ? error.message : String(error);
    } finally {
      this._busy = false;
      this._status = '';
    }
  }

  _renderProviders() {
    const providers = aiProviders();
    if (providers.length < 2) return nothing;
    return html`<label class="str-field">
      <span class="str-label">${this._m.provider}</span>
      <select class="str-input" part="input" @change=${(e: Event) => this._pick(inputValue(e))}>
        ${providers.map(
          (p) =>
            html`<option value=${p.id} ?selected=${p.id === this._providerId}>${p.name}</option>`
        )}
      </select>
    </label>`;
  }

  /** "How do I get a key?", folded: the provider's steps and what the key is */
  _renderKeyHelp(provider: AiProvider) {
    const m = this._m;
    return html`<details class="key-help">
      <summary>${m.keyHelp}</summary>
      ${
        provider.keySteps?.length
          ? html`<ol>
              ${provider.keySteps.map((step) => html`<li>${step}</li>`)}
            </ol>`
          : html`<p>
              <a href=${provider.keyUrl} target="_blank" rel="noreferrer">${provider.keyUrl}</a>
            </p>`
      }
      <p>${m.keyHelpSafety(provider.name)}</p>
    </details>`;
  }

  override render() {
    const m = this._m;
    const provider = aiProvider(this._providerId);
    if (!provider) return html`<p class="str-message">${m.noProvider}</p>`;
    return html`<form @submit=${(e: Event) => void this._fill(e)}>
      ${this._renderProviders()}
      <label class="str-field">
        <span class="str-label">${provider.keyLabel}</span>
        <input
          class="str-input"
          part="input"
          type="password"
          autocomplete="off"
          .value=${this._key}
          @input=${(e: Event) => {
            this._key = inputValue(e);
          }}
        />
        <span class="str-hint">
          <a href=${provider.keyUrl} target="_blank" rel="noreferrer">${provider.keyUrl}</a>
          ${provider.note ?? ''}
        </span>
      </label>
      ${this._renderKeyHelp(provider)}
      <label class="str-checkbox">
        <input
          type="checkbox"
          .checked=${this._remember}
          @change=${(e: Event) => {
            this._remember = (e.target as HTMLInputElement).checked;
          }}
        />
        ${m.remember}
      </label>
      <label class="str-field">
        <span class="str-label">${m.text}</span>
        <textarea
          class="str-input"
          part="input"
          .value=${this._text}
          @input=${(e: Event) => {
            this._text = inputValue(e);
          }}
        ></textarea>
        <span class="str-hint">${m.textHint}</span>
      </label>
      <label class="str-field">
        <span class="str-label">${m.image}</span>
        <input
          type="file"
          accept="image/jpeg,image/png,image/gif,image/webp"
          @change=${(e: Event) => {
            this._image = (e.target as HTMLInputElement).files?.[0];
          }}
        />
      </label>
      <p class="str-hint">${m.privacy(provider.name)}</p>
      <div class="row">
        <button
          type="submit"
          class="str-button str-filled"
          part="button primary"
          ?disabled=${this._busy}
        >
          ${m.fill}
        </button>
        ${this._status ? html`<span class="str-hint" role="status">${this._status}</span>` : nothing}
      </div>
      ${this._error ? html`<p class="str-message str-error" role="alert">${this._error}</p>` : nothing}
    </form>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-ai-fill': StrAiFill;
  }
}
