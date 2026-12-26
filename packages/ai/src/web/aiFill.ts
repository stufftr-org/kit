/**
 * <str-ai-fill>: fills the composer's form from text (and an image) with an AI the user picks,
 * with their own key. Opened from the composer's "⋯" menu (the `ai-fill` action at
 * `composer-menu`); links the text doesn't have are shown to confirm first, then its `composer`
 * gets the result as its form (`restart(prefill)`), for the user to check before publishing.
 * Logic: `askFill`, `suggestedFillLinks` and `readFill` of `@stufftr/ai`.
 */

import type { NostrPostManifest } from '@stufftr/manifest/types';
import { StrElement, strStyles } from '@stufftr/ui/web';
import { html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { type AiFillMessages, DEFAULT_AI_FILL_MESSAGES } from '../aiFillMessages';
import { aiFillStyles } from '../aiFillStyles';
import { imageOfFile, rememberedKey, rememberKey } from '../browser';
import {
  type AiProvider,
  aiProvider,
  aiProviders,
  askFill,
  readFill,
  type SuggestedLink,
  suggestedFillLinks,
} from '../index';

/** The composer it fills (a composed `StrPost`'s menu gives this) */
export interface FillableComposer {
  manifest?: unknown;
  restart: (prefill?: Record<string, unknown>) => void;
}

/** An answer whose links wait for the user */
interface Answer {
  text: string;
  links: SuggestedLink[];
  ticked: ReadonlySet<string>;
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
  @state() _answer?: Answer;

  get _m(): AiFillMessages {
    return { ...DEFAULT_AI_FILL_MESSAGES, ...this.messages };
  }

  _pick(id: string): void {
    this._providerId = id;
    this._key = rememberedKey(id);
    this._remember = this._key !== '';
  }

  get _form(): NostrPostManifest | undefined {
    return (this.composer?.manifest as NostrPostManifest | undefined) ?? this.manifest;
  }

  /** What the answer is read with */
  get _source() {
    return { exclude: this.exclude, text: this._text, hasImage: this._image !== undefined };
  }

  /** Runs a step: the button waits, a failure shows */
  async _step(status: string, run: () => Promise<void>): Promise<void> {
    this._busy = true;
    this._error = '';
    this._status = status;
    try {
      await run();
    } catch (error) {
      this._error = error instanceof Error ? error.message : String(error);
    } finally {
      this._busy = false;
      this._status = '';
    }
  }

  async _ask(e: Event): Promise<void> {
    e.preventDefault();
    const provider = aiProvider(this._providerId);
    const manifest = this._form;
    if (!provider || !manifest) return;
    if (!this._key) {
      this._error = this._m.noKey;
      return;
    }
    rememberKey(provider.id, this._remember ? this._key : undefined);
    await this._step(this._m.asking(provider.name), async () => {
      const image = this._image ? await imageOfFile(this._image) : undefined;
      const text = await askFill(manifest, {
        provider,
        apiKey: this._key,
        text: this._text,
        exclude: this.exclude,
        onStatus: (status) => {
          this._status = status;
        },
        ...(image ? { image } : {}),
      });
      this._status = this._m.checkingLinks;
      const links = await suggestedFillLinks(manifest, text, this._source);
      const ticked = new Set(links.filter((l) => l.checked).map((l) => l.link));
      const answer = { text, links, ticked };
      if (links.length > 0) this._answer = answer;
      else await this._use(manifest, answer);
    });
  }

  /** Fills the form with the answer and its ticked links */
  async _use(manifest: NostrPostManifest, { text, ticked }: Answer): Promise<void> {
    const filled = await readFill(manifest, text, { ...this._source, confirmed: [...ticked] });
    if (!filled.success) throw filled.error;
    this._answer = undefined;
    this.composer?.restart(filled.data.formData);
    const done = { bubbles: true, composed: true };
    this.dispatchEvent(new CustomEvent('str-ai-filled', { detail: filled.data, ...done }));
    this.dispatchEvent(new CustomEvent('str-action-done', done));
  }

  _confirm(e: Event, answer: Answer): void {
    e.preventDefault();
    const manifest = this._form;
    if (manifest) void this._step('', () => this._use(manifest, answer));
  }

  _tick(answer: Answer, link: string, on: boolean): void {
    const others = [...answer.ticked].filter((l) => l !== link);
    this._answer = { ...answer, ticked: new Set(on ? [...others, link] : others) };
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

  /** The links the text doesn't have, each to open and tick */
  _renderLinks(answer: Answer) {
    const m = this._m;
    return html`<form @submit=${(e: Event) => this._confirm(e, answer)}>
      <h3 class="str-label">${m.linksHeading}</h3>
      <p class="str-hint">${m.linksHint}</p>
      ${answer.links.map(
        ({ link, names, checked }) => html`<div class="link">
          <label class="str-checkbox">
            <input
              type="checkbox"
              aria-label=${link}
              .checked=${answer.ticked.has(link)}
              @change=${(e: Event) =>
                this._tick(answer, link, (e.target as HTMLInputElement).checked)}
            />
          </label>
          <span>
            <a href=${link} target="_blank" rel="noopener noreferrer">${link}</a>
            <span class="str-hint">${m.linkNote(names, checked)}</span>
          </span>
        </div>`
      )}
      ${this._renderEnd(html`<button
        type="button"
        class="str-button str-text"
        part="button"
        ?disabled=${this._busy}
        @click=${() => {
          this._answer = undefined;
        }}
      >
        ${m.back}
      </button>`)}
    </form>`;
  }

  /** The button that goes on, what is going on, and what went wrong */
  _renderEnd(before: unknown = nothing) {
    return html`<div class="row">
        ${before}
        <button
          type="submit"
          class="str-button str-filled"
          part="button primary"
          ?disabled=${this._busy}
        >
          ${this._m.fill}
        </button>
        ${this._status ? html`<span class="str-hint" role="status">${this._status}</span>` : nothing}
      </div>
      ${this._error ? html`<p class="str-message str-error" role="alert">${this._error}</p>` : nothing}`;
  }

  override render() {
    const m = this._m;
    const provider = aiProvider(this._providerId);
    if (!provider) return html`<p class="str-message">${m.noProvider}</p>`;
    if (this._answer) return this._renderLinks(this._answer);
    return html`<form @submit=${(e: Event) => void this._ask(e)}>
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
      ${this._renderEnd()}
    </form>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-ai-fill': StrAiFill;
  }
}
