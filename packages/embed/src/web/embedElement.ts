/**
 * <str-post-embed>: any component as a snippet to paste, or as a page put online (#435). With
 * `.event` it starts from that event (the "⋯" menu's "Embed / Share"), else with a choice of
 * components. `preview` shows the component live. Parts: `container`, `input`, `button`,
 * `primary`, `hint`, `error`, `content`.
 */

import { type Deployment, type DeployStep, deploySite, SITE_EXISTS } from '@stufftr/nsite';
import { strExportParts } from '@stufftr/ui';
import { StrElement, strStyles } from '@stufftr/ui/web';
import '@stufftr/ui/web/copy';
import '@stufftr/ui/web/segmented';
import '@stufftr/web';
import { html, nothing } from 'lit';
import { customElement, property, query, state } from 'lit/decorators.js';
import {
  EMBED_COMPONENTS,
  type EmbeddableEvent,
  embedComponent,
  embedForEvent,
} from '../components';
import { buildEmbed, buildPage, type EmbedOptions, type PageOptions } from '../embed';
import { eventPreview } from '../eventPreview';
import {
  attributesToOptions,
  type ElementOption,
  optionsManifest,
  optionsToAttributes,
  parseAttributes,
} from '../options';
import { elementOptions } from './elementOptions';
import { DEFAULT_EMBED_MESSAGES, type EmbedMessages } from './embedMessages';
import { embedStyles } from './embedStyles';

/** Loads a component's element, so its attributes are known and it can be previewed */
const LOAD: Readonly<Record<string, () => Promise<unknown>>> = {
  calendar: () => import('@stufftr/calendar/web'),
  article: () => import('@stufftr/article/web'),
  list: () => import('@stufftr/list/web'),
  chat: () => import('@stufftr/chat/web'),
  wiki: () => import('@stufftr/wiki/web'),
};

type Switch = 'signIn' | 'offline' | 'sync' | 'preview' | 'installable' | 'reuse';
type Text = 'title' | 'description' | 'image' | 'sourceLabel' | 'sourceUrl' | 'openIn' | 'name';

/** A new page's short name: random, so it never meets one the user has */
const newName = () => `p${crypto.randomUUID().replace(/-/g, '').slice(0, 11)}`;

/** What the form is made of: a change makes an earlier deployment's banner stale */
const EDITS = ['_value', '_text', '_on', '_more', 'component', 'event', 'initial'];

@customElement('str-post-embed')
export class NostrPostEmbed extends StrElement {
  static override styles = [...strStyles, embedStyles];

  /** What to embed; without it the user picks a component */
  @property({ attribute: false }) event?: EmbeddableEvent & { content: string };
  /** The component to start with (an id of EMBED_COMPONENTS) */
  @property() component = 'feed';
  /** Attributes to start with, where the component takes them (e.g. `manifest`) */
  @property({ attribute: false }) initial: Record<string, string> = {};
  /** Show the component live */
  @property({ type: Boolean }) preview = false;
  /** Overrides of DEFAULT_EMBED_MESSAGES (e.g. translations) */
  @property({ type: Object, attribute: false }) messages: Partial<EmbedMessages> = {};

  @state() _tab: 'snippet' | 'page' = 'snippet';
  @state() _value: Record<string, unknown> = {};
  @state() _more = '';
  @state() _on: Record<Switch, boolean> = {
    signIn: true,
    offline: false,
    sync: false,
    preview: true,
    installable: false,
    reuse: true,
  };
  @state() _text: Partial<Record<Text, string>> = { name: newName() };
  @state() _step?: DeployStep;
  @state() _done?: Deployment;
  @state() _error?: string;
  @query('.preview') _previewBox?: HTMLElement;

  get _m(): EmbedMessages {
    return { ...DEFAULT_EMBED_MESSAGES, ...this.messages };
  }

  /** The component embedded: the event's (`.event`), else the one chosen; `component` isn't changed */
  get _chosen(): string {
    return this.event ? embedForEvent(this.event).component : this.component;
  }

  override willUpdate(changed: Map<string, unknown>): void {
    // A deployment or its failure is of the form as it was: changed since, it no longer shows
    // (review 6471440531)
    if (EDITS.some((name) => changed.has(name)) && !changed.has('_done')) {
      this._done = undefined;
      this._error = undefined;
    }
    if (changed.has('event') && this.event) {
      const { attributes } = embedForEvent(this.event);
      const { title, description, image } = eventPreview(this.event);
      const here = location.protocol === 'https:' ? location.href : undefined;
      this._text = { ...this._text, title, description, image, sourceUrl: here };
      void this._load(attributes);
    } else if (changed.has('event') && changed.get('event')) {
      // The event taken away: the chosen component again, without the event's texts
      const { title: _t, description: _d, image: _i, sourceUrl: _s, ...rest } = this._text;
      this._text = rest;
      void this._load(this.initial);
    } else if (changed.has('component')) void this._load(this.initial);
    else if (changed.has('initial')) {
      this._value = { ...this._value, ...attributesToOptions(this._options, this.initial) };
    }
  }

  /** The chosen component's element, then its form with `attributes` filled in */
  async _load(attributes: Record<string, string>): Promise<void> {
    const component = embedComponent(this._chosen);
    await LOAD[component?.module ?? '']?.();
    this._value = attributesToOptions(elementOptions(component?.tagName ?? ''), attributes);
  }

  get _options(): ElementOption[] {
    return elementOptions(embedComponent(this._chosen)?.tagName ?? '');
  }

  get _embed(): EmbedOptions {
    const { signIn, offline, sync } = this._on;
    const attributes = {
      ...optionsToAttributes(this._options, this._value),
      ...parseAttributes(this._more),
    };
    return { component: this._chosen, attributes, signIn, offline, sync };
  }

  get _page(): PageOptions {
    const t = this._text;
    return {
      title: t.title || embedComponent(this._chosen)?.label || '',
      description: t.description || undefined,
      image: t.image || undefined,
      preview: this._on.preview,
      source: t.sourceUrl ? { label: t.sourceLabel || 'See more', url: t.sourceUrl } : undefined,
      openIn: t.openIn || undefined,
      installable: this._on.installable,
    };
  }

  async _deploy(replace = false): Promise<void> {
    this._error = this._done = undefined;
    const files = buildPage(this._embed, this._page);
    if (!files.success) {
      this._error = files.error.message;
      return;
    }
    const { title, description } = this._page;
    const result = await deploySite(files.data, {
      name: this._text.name ?? '',
      title,
      description,
      reuse: this._on.reuse,
      replace,
      onStep: (step) => {
        this._step = step;
      },
    });
    this._step = undefined;
    if (result.success) this._done = result.data;
    else this._error = result.error.message;
  }

  /** The live preview is a real element: made again when its attributes change */
  override updated(): void {
    const box = this._previewBox;
    const tag = embedComponent(this._chosen)?.tagName;
    const { attributes } = this._embed;
    const key = JSON.stringify([tag, attributes]);
    if (!box || !tag || box.dataset.key === key || !buildEmbed(this._embed).success) return;
    box.dataset.key = key;
    const element = document.createElement(tag);
    for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
    box.replaceChildren(element);
  }

  _switch(name: Switch) {
    return html`<label class="str-checkbox" part="label"
      ><input
        type="checkbox"
        .checked=${this._on[name]}
        @change=${(e: Event) => {
          this._on = { ...this._on, [name]: (e.target as HTMLInputElement).checked };
        }}
      />${this._m[name]}</label
    >`;
  }

  _input(name: Text, hint?: string) {
    return html`<label part="label"
      >${this._m[name]}
      <input
        class="str-input"
        part="input"
        .value=${this._text[name] ?? ''}
        @input=${(e: Event) => {
          this._text = { ...this._text, [name]: (e.target as HTMLInputElement).value };
        }}
      />${hint ? html`<span class="str-hint" part="hint">${hint}</span>` : nothing}</label
    >`;
  }

  _renderSnippet() {
    const snippet = buildEmbed(this._embed);
    if (!snippet.success) {
      return html`<div class="str-message str-error" part="error">${snippet.error.message}</div>`;
    }
    return html`<span class="str-hint" part="hint">${this._m.snippetHint}</span>
      <pre class="str-code" part="content">${snippet.data}</pre>
      <str-copy .text=${snippet.data} exportparts="button"></str-copy>`;
  }

  _renderResult() {
    const m = this._m;
    if (this._step) return html`<span class="str-hint" role="status">${m.steps[this._step]}</span>`;
    if (this._error === SITE_EXISTS) {
      return html`<div class="str-message str-warning" part="error">${m.exists}</div>
        <button type="button" class="str-button" part="button" @click=${() => this._deploy(true)}>
          ${m.replace}
        </button>`;
    }
    if (this._error)
      return html`<div class="str-message str-error" part="error">${this._error}</div>`;
    if (!this._done) return nothing;
    const { url, reused, dryRun } = this._done;
    const text = dryRun ? m.testMode : reused ? m.reused : m.deployed;
    return html`<div class="str-message str-success" role="status">
        ${text} <a class="url" href=${url} target="_blank" rel="noopener">${url}</a>
      </div>
      <str-copy .text=${url} exportparts="button"></str-copy>`;
  }

  _renderPage() {
    const m = this._m;
    return html`<span class="str-hint" part="hint">${m.pageHint}</span>
      ${this._input('title')} ${this._input('description')} ${this._input('image')}
      <details part="content">
        <summary>${m.more}</summary>
        <div class="group">
          ${this._switch('preview')} ${this._switch('reuse')} ${this._switch('installable')}
          ${this._input('sourceLabel')} ${this._input('sourceUrl')} ${this._input('openIn')}
          ${this._input('name', m.nameHint)}
        </div>
      </details>
      <div class="str-toolbar" part="actions">
        <button
          type="button"
          class="str-button str-filled"
          part="button primary"
          ?disabled=${!!this._step}
          @click=${() => this._deploy()}
        >
          ${m.deploy}
        </button>
      </div>
      ${this._renderResult()}`;
  }

  _renderOptions() {
    const m = this._m;
    return html`<details part="content">
      <summary>${m.options}</summary>
      <div class="group">
        <str-post-fields
          exportparts=${strExportParts}
          .manifest=${optionsManifest(this._options)}
          .value=${this._value}
          @change=${(e: CustomEvent<{ value: Record<string, unknown> }>) => {
            if (e.detail?.value) this._value = e.detail.value;
          }}
        ></str-post-fields>
        <label part="label"
          >${m.moreAttributes}
          <textarea
            class="str-input"
            part="input"
            rows="3"
            .value=${this._more}
            @input=${(e: Event) => {
              this._more = (e.target as HTMLTextAreaElement).value;
            }}
          ></textarea>
          <span class="str-hint" part="hint">${m.moreAttributesHint}</span></label
        >
      </div>
    </details>`;
  }

  override render() {
    const m = this._m;
    return html`<div class="body" part="container">
      ${
        this.event
          ? nothing
          : html`<label part="label"
              >${m.component}
              <select
                class="str-input"
                part="input"
                @change=${(e: Event) => {
                  this.component = (e.target as HTMLSelectElement).value;
                }}
              >
                ${EMBED_COMPONENTS.map(
                  (c) =>
                    html`<option value=${c.id} ?selected=${c.id === this.component}>${c.label}</option>`
                )}
              </select></label
            >`
      }
      ${this._renderOptions()}
      <fieldset class="group">
        ${this._switch('signIn')} ${this._switch('offline')} ${this._switch('sync')}
      </fieldset>
      <str-segmented
        exportparts="button"
        .options=${[{ value: 'snippet', label: m.snippet }, { value: 'page', label: m.page }]}
        value=${this._tab}
        @str-segmented-change=${(e: CustomEvent<{ value: string }>) => {
          this._tab = e.detail.value === 'page' ? 'page' : 'snippet';
        }}
      ></str-segmented>
      ${this._tab === 'snippet' ? this._renderSnippet() : this._renderPage()}
      ${
        this.preview
          ? html`<h3 class="str-title" part="title">${m.livePreview}</h3>
              <div class="preview"></div>`
          : nothing
      }
    </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-post-embed': NostrPostEmbed;
  }
}
