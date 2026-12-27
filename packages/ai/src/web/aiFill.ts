/**
 * <str-ai-fill>: fills the composer's form from text (and an image) with an AI the user picks,
 * with their own key, from the composer's "⋯" menu (action `ai-fill` at `composer-menu`). What the form has (`composer.values`) is sent as facts and stays: only empty
 * fields are filled. Links the text doesn't have are shown to confirm first, then its `composer`
 * gets the result (`restart(prefill)`), and the filled fields are listed for the user to check.
 * Logic: `askFill`, `suggestedFillLinks` and `readFill` of `@stufftr/ai`.
 */

import { isEmptyValue } from '@stufftr/core/helpers/values';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import { StrElement, strStyles } from '@stufftr/ui/web';
import { html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { type AiFillMessages, DEFAULT_AI_FILL_MESSAGES } from '../aiFillMessages';
import { aiFillStyles } from '../aiFillStyles';
import {
  imageOfFile,
  imageOfUrl,
  rememberedKey,
  rememberedProvider,
  rememberKey,
  rememberProvider,
} from '../browser';
import {
  type AiImage,
  type AiProvider,
  aiProvider,
  aiProviders,
  askFill,
  excludedFields,
  fieldsToFill,
  fillPrompt,
  fromVersions,
  givenFields,
  givenImage,
  givenValues,
  labelOf,
  readFill,
  rewritten,
  suggestedFillLinks,
  thinFields,
  type UnusedAnswer,
  unusedAnswers,
} from '../index';
import {
  renderAnyAi,
  renderCheckbox,
  renderFilled,
  renderKey,
  renderLinks,
  renderSuggestions,
} from './aiFillParts';
import {
  type Answer,
  type FillableComposer,
  inputValue,
  type Offered,
  offer,
  withTick,
} from './fillable';

@customElement('str-ai-fill')
export class StrAiFill extends StrElement {
  static override styles = [...strStyles, aiFillStyles];

  @property({ attribute: false }) composer?: FillableComposer;
  /** The form to fill when there's no composer's */
  @property({ attribute: false }) manifest?: NostrPostManifest;
  /** Fields never filled, besides the manifest's `ai-fill` declarations */
  @property({ attribute: false }) exclude: string[] = [];
  @property({ attribute: false }) messages: Partial<AiFillMessages> = {};

  @state() _providerId = aiProvider(rememberedProvider())?.id ?? '';
  @state() _key = rememberedKey(this._providerId);
  @state() _remember = this._key !== '';
  /** The text and the image it opens with, e.g. a post shared from another app */
  @property({ attribute: false }) text = '';
  @property({ attribute: false }) image?: File;
  @state() _status = '';
  @state() _error = '';
  @state() _busy = false;
  @state() _answer?: Answer;
  @state() _sendFormImage = true;
  /** The names of the fields it filled, once it did */
  @state() _filled?: readonly string[];
  /** What the AI gave that isn't in the form */
  @state() _unused: readonly UnusedAnswer[] = [];
  /** The chosen image goes into the form too */
  @state() _keepImage = true;
  /** What other people's versions have that the form doesn't */
  @state() _versions?: Offered;
  /** The AI's better texts, to compare */
  @state() _better?: Offered;
  /** Ask for better versions of the short texts too: when a page is improved */
  @property({ type: Boolean }) improve = false;
  /** Another AI's answer, pasted; its prompt is made once that part was opened */
  @state() _pasted = '';
  @state() _anyAi = false;

  get _m(): AiFillMessages {
    return { ...DEFAULT_AI_FILL_MESSAGES, ...this.messages };
  }

  _pick(id: string): void {
    this._providerId = id;
    rememberProvider(id);
    this._key = rememberedKey(id);
    this._remember = this._key !== '';
  }

  get _form(): NostrPostManifest | undefined {
    return (this.composer?.manifest as NostrPostManifest | undefined) ?? this.manifest;
  }

  get _out(): string[] {
    return [...this.exclude, ...(this.composer?.fixedFields ?? [])];
  }

  /** What the answer is read with */
  get _source() {
    return {
      exclude: this._out,
      text: this.text,
      hasImage: Boolean(this.image ?? this._formImage),
      values: this.composer?.values,
      improve: this._improve,
    };
  }

  /** The short texts of the form, which an AI may write better */
  get _thin() {
    const manifest = this._form;
    const out = manifest ? excludedFields(manifest, this._out) : [];
    return manifest
      ? thinFields(manifest, this.composer?.values).filter((f) => !out.includes(f.id))
      : [];
  }

  get _improve(): string[] {
    return this.improve ? this._thin.map((f) => f.id) : [];
  }

  override connectedCallback(): void {
    super.connectedCallback();
    void this.updateComplete.then(() => this._look());
  }

  /** Looks first: what others wrote about the same page needs no AI (#509) */
  async _look(): Promise<void> {
    const { composer } = this;
    const versions = await composer?.otherVersions?.().catch(() => []);
    const manifest = this._form;
    if (!versions?.length || !manifest) return;
    this._versions = offer(fromVersions(manifest, composer?.values ?? {}, versions));
  }

  /** Puts the ticked suggestions into the form; the rest stays as it is */
  _take({ suggestions, ticked }: Offered): void {
    const taken = suggestions.filter((s) => ticked.has(s.id)).map((s) => [s.id, s.suggested]);
    this.composer?.restart({ ...this.composer.values, ...Object.fromEntries(taken) });
  }

  /** The picture in the form, when it is sent */
  get _formImage(): string | undefined {
    return this._sendFormImage ? this._imageInForm : undefined;
  }

  get _imageInForm(): string | undefined {
    const manifest = this._form;
    return manifest && givenImage(manifest, givenValues(manifest, this.composer?.values));
  }

  /** Whether the form has room for the chosen image as its picture */
  get _mayKeepImage(): boolean {
    const hasField = this._form?.fields.some((f) => f.uiPlugin === 'media');
    return Boolean(this.image && hasField && !this._imageInForm && this.composer?.addFiles);
  }

  /** The names of the fields the user filled in, sent as facts */
  get _given(): string[] {
    const manifest = this._form;
    if (!manifest) return [];
    const improve = this._improve;
    return givenFields(manifest, givenValues(manifest, this.composer?.values))
      .filter((field) => !improve.includes(field.id))
      .map(labelOf);
  }

  /** The image to send: the chosen file, else the form's picture */
  async _imageToSend(): Promise<AiImage | undefined> {
    if (this.image) return imageOfFile(this.image);
    const url = this._formImage;
    if (!url) return undefined;
    const file = this.composer?.fileOf?.(url);
    return (file ? imageOfFile(file) : imageOfUrl(url)).catch(() => {
      throw new Error(this._m.formImageUnread);
    });
  }

  /** Why it can't ask yet */
  _problem(manifest: NostrPostManifest): string | undefined {
    const { text, hasImage, exclude, values, improve } = this._source;
    if (!this._key) return this._m.noKey;
    if (!text.trim() && !hasImage && this._given.length + improve.length === 0)
      return this._m.nothingToRead;
    return fieldsToFill(manifest, { exclude, values, improve }).length
      ? undefined
      : this._m.nothingToFill;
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
    const problem = this._problem(manifest);
    if (problem) {
      this._error = problem;
      return;
    }
    rememberKey(provider.id, this._remember ? this._key : undefined);
    await this._step(this._m.asking(provider.name), async () => {
      const image = await this._imageToSend();
      const text = await askFill(manifest, {
        provider,
        apiKey: this._key,
        text: this.text,
        exclude: this._out,
        values: this.composer?.values,
        improve: this._improve,
        onStatus: (status) => {
          this._status = status;
        },
        ...(image ? { image } : {}),
      });
      this._status = this._m.checkingLinks;
      await this._read(manifest, text);
    });
  }

  /** Reads an answer: its links are asked about first, else the form is filled */
  async _read(manifest: NostrPostManifest, text: string): Promise<void> {
    const links = await suggestedFillLinks(manifest, text, this._source);
    const ticked = new Set(links.filter((l) => l.checked).map((l) => l.link));
    const answer = { text, links, ticked };
    if (links.length > 0) this._answer = answer;
    else await this._use(manifest, answer);
  }

  /** Fills the form with the answer and its ticked links */
  async _use(manifest: NostrPostManifest, { text, ticked }: Answer): Promise<void> {
    const filled = await readFill(manifest, text, { ...this._source, confirmed: [...ticked] });
    if (!filled.success) throw filled.error;
    this._answer = undefined;
    const { formData, formatId } = filled.data;
    const better = rewritten(manifest, this.composer?.values ?? {}, formData, this._improve);
    this._better = offer(better);
    // A text the form has is replaced only once the user ticked it
    const rewrittenData = Object.fromEntries(better.map((s) => [s.id, s.suggested]));
    for (const id of this._improve) delete formData[id];
    const fields = manifest.fields.filter((f) => !isEmptyValue(formData[f.id]));
    this._unused = unusedAnswers(manifest, text, { ...formData, ...rewrittenData }, this._source);
    const { composer } = this;
    const picture = this._mayKeepImage && this._keepImage ? this.image : undefined;
    if (composer && fields.length > 0) {
      // A date the AI read decides between all-day and timed; the user's own date did already
      if (formatId && fields.some((f) => f.type === 'date')) composer.format = formatId;
      const added = Object.fromEntries(fields.map((f) => [f.id, formData[f.id]]));
      composer.restart({ ...composer.values, ...added });
      composer.aiDraft = true;
    }
    this._filled = fields.map(labelOf);
    if (picture) void composer?.addFiles?.([picture]);
    this.dispatchEvent(
      new CustomEvent('str-ai-filled', { detail: filled.data, bubbles: true, composed: true })
    );
  }

  _done(): void {
    this._filled = undefined;
    this._better = undefined;
    this.dispatchEvent(new CustomEvent('str-action-done', { bubbles: true, composed: true }));
  }

  _confirm(e: Event, answer: Answer): void {
    e.preventDefault();
    const manifest = this._form;
    if (manifest) void this._step('', () => this._use(manifest, answer));
  }

  _tick(answer: Answer, link: string, on: boolean): void {
    this._answer = { ...answer, ticked: withTick(answer.ticked, link, on) };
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

  /** The links the text doesn't have, each to open and tick */
  _renderLinks(answer: Answer) {
    const m = this._m;
    const tick = (link: string, on: boolean) => this._tick(answer, link, on);
    return html`<form @submit=${(e: Event) => this._confirm(e, answer)}>
      ${renderLinks(answer.links, answer.ticked, tick, m)}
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

  /** The image: the form's own picture, or another file, kept in the form if the user wants */
  _renderImage() {
    const m = this._m;
    return html`${
      this._imageInForm && !this.image
        ? renderCheckbox(m.formImage, this._sendFormImage, (on) => {
            this._sendFormImage = on;
          })
        : nothing
    }
      <label class="str-field">
        <span class="str-label">${m.image}</span>
        <input
          type="file"
          accept="image/jpeg,image/png,image/gif,image/webp"
          @change=${(e: Event) => {
            this.image = (e.target as HTMLInputElement).files?.[0];
          }}
        />
        ${this.image ? html`<span class="str-hint">${this.image.name}</span>` : nothing}
      </label>
      ${
        this._mayKeepImage
          ? renderCheckbox(m.keepImage, this._keepImage, (on) => {
              this._keepImage = on;
            })
          : nothing
      }`;
  }

  /** The AI's better texts beside the form's, until the user took some */
  _renderBetter() {
    const text = { heading: this._m.suggestionsHeading, hint: this._m.suggestionsHint };
    const change = (offered?: Offered) => {
      this._better = offered;
    };
    const take = (offered: Offered) => {
      this._take(offered);
      if (this.composer) this.composer.aiDraft = true;
    };
    return renderSuggestions(this._better, text, { change, take }, this._m);
  }

  /** What others wrote about the same page */
  _renderVersions() {
    const text = { heading: this._m.versionsHeading, hint: this._m.versionsHint };
    const change = (offered?: Offered) => {
      this._versions = offered;
    };
    const take = (offered: Offered) => this._take(offered);
    return renderSuggestions(this._versions, text, { change, take }, this._m);
  }

  _renderAnyAi() {
    const manifest = this._form;
    if (!manifest) return nothing;
    const prompt = this._anyAi ? fillPrompt(manifest, this.text, this._source) : '';
    return renderAnyAi(
      { prompt, answer: this._pasted, isBusy: this._busy },
      {
        open: () => {
          this._anyAi = true;
        },
        answer: (text) => {
          this._pasted = text;
        },
        use: () => void this._step(this._m.checkingLinks, () => this._read(manifest, this._pasted)),
      },
      this._m
    );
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
    if (this._filled) {
      return html`${this._renderBetter()}${renderFilled(this._filled, this._unused, () => this._done(), m)}`;
    }
    if (this._answer) return this._renderLinks(this._answer);
    return html`<form @submit=${(e: Event) => void this._ask(e)}>
      ${this._renderVersions()}
      ${this._renderSource()}
      ${provider ? this._renderProvider(provider) : html`<p class="str-message">${m.noProvider}</p>`}
      ${this._renderAnyAi()}
    </form>`;
  }

  /** Which AI, with its key, and the button that asks it */
  _renderProvider(provider: AiProvider) {
    const m = this._m;
    return html`${this._renderProviders()}
      ${renderKey(
        provider,
        this._key,
        (key) => {
          this._key = key;
        },
        m
      )}
      ${renderCheckbox(m.remember, this._remember, (on) => {
        this._remember = on;
      })}
      <p class="str-hint">${m.privacy(provider.name)}</p>
      ${this._renderEnd()}`;
  }

  /** What it reads: the form's values, a text, an image */
  _renderSource() {
    const m = this._m;
    const given = this._given;
    return html`${given.length ? html`<p class="str-hint given">${m.given(given)}</p>` : nothing}
      <label class="str-field">
        <span class="str-label">${m.text}</span>
        <textarea
          class="str-input"
          part="input"
          .value=${this.text}
          @input=${(e: Event) => {
            this.text = inputValue(e);
          }}
        ></textarea>
        <span class="str-hint">${m.textHint}</span>
      </label>
      ${
        this._thin.length > 0
          ? renderCheckbox(m.improve(this._thin.map(labelOf)), this.improve, (on) => {
              this.improve = on;
            })
          : nothing
      }
      ${this._renderImage()}`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-ai-fill': StrAiFill;
  }
}
