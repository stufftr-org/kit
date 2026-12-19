/**
 * @stufftr/web/render - <str-post-form>: the element of `StrPost` (#695). `<str-render>` places
 * the post's fields inside it and keeps their values in the post's scope; this element adds what
 * a post has around them:
 *
 * - in compose and edit mode, the Publish button (`str-post-submit`, which `<str-render>` turns
 *   into the post's `submit`: `publish` unless `on.submit` says otherwise) and how publishing goes;
 * - in view mode with an `address` (or the app's `.events`) and nothing inside, the post at that
 *   address (#698): its post type's body (`postType`, else the one the event names) drawn with the
 *   post's values and the page as `/host/event`, so its fields show their views and its lists the
 *   posts linking it; inside a `<str-compose-linked>` for their "Add". With `thread`, the event's
 *   own card follows (`<str-post-address>`: its author, menu, comments and reactions, not its
 *   fields again);
 * - with `postType`, that post type's body, loaded and drawn in its own `<str-render>`.
 */

import type { ActionOutput } from '@stufftr/manifest/actionTypes';
import type { EventStandardsIssue } from '@stufftr/manifest/standardsCheck';
import type { Template } from '@stufftr/manifest/template';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import type { RenderMode } from '@stufftr/render/components';
import type { PostPage } from '@stufftr/render/postPage';
import type { Spec } from '@stufftr/render/specTypes';
import type { SignedEvent } from '@stufftr/signer';
import { StrElement, strStyles } from '@stufftr/ui/web';
import { html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { DEFAULT_POST_MESSAGES, type PostMessages } from './postMessages';
import { postStyles } from './postStyles';
import { POST_STATUS_EVENT, type PostStatusDetail } from './renderPost';

/** What `<str-post-form>` fires when its Publish button is pressed */
export const POST_SUBMIT_EVENT = 'str-post-submit';

/** `<str-render>` and `<str-compose-linked>`, loaded once, on first use */
let renderer: Promise<unknown> | undefined;
const loadRenderer = (): Promise<unknown> =>
  (renderer ??= Promise.all([import('./renderElement'), import('./composeLinked')]));

@customElement('str-post-form')
export class StrPostForm extends StrElement {
  static override styles = [...strStyles, postStyles];

  @property({ attribute: false }) mode: RenderMode = 'compose';
  /** A post type to load and draw (its manifest's address) */
  @property() postType?: string;
  /** In view mode, the post at this address (when nothing is placed inside) */
  @property() address?: string;
  /** In view mode, the post's versions as the app has them (instead of loading `address`) */
  @property({ attribute: false }) events?: SignedEvent[];
  /** The version shown (default the newest), e.g. the one a wiki's resolver picked */
  @property({ attribute: false }) shown?: SignedEvent;
  /** Its values, when the app reads its kind itself (default read with the post type) */
  @property({ attribute: false }) values?: Record<string, unknown>;
  /** In view mode, after the post: its card with comments and reactions */
  @property({ type: Boolean }) thread = false;
  /** With `thread`: an Edit button on its card */
  @property({ type: Boolean }) editable = false;
  /** In view mode, leaves out fields without a value (default on; Q13) */
  @property({ attribute: false }) hideEmpty = true;
  /** Field ids whose views aren't drawn here (still published, still in its values; Q12) */
  @property({ attribute: false }) hideFields?: string[];
  @property({ type: Array }) relays?: string[];
  // The post's contract: read by the loader and publishing, not by the element
  @property({ attribute: false }) rules?: unknown[];
  @property({ attribute: false }) output?: unknown;
  @property({ attribute: false }) publishFormats?: unknown[];
  @property({ attribute: false }) actions?: unknown[];
  @property({ type: Boolean }) linkManifest?: boolean;
  @property({ attribute: false }) lists?: unknown[];
  @property() listType?: string;
  @property({ attribute: false }) wikiConfig?: unknown;
  @property({ attribute: false }) constants?: unknown;
  @property({ attribute: false }) alt?: Template;
  @property({ attribute: false }) messages: Partial<PostMessages> = {};

  /** What the values would publish that the NIPs don't define (set by `<str-render>`) */
  @property({ attribute: false }) standardsWarnings: readonly EventStandardsIssue[] = [];
  @state() _status?: PostStatusDetail;
  @state() _type?: { spec: Spec; post?: NostrPostManifest; output?: ActionOutput };
  @state() _typeError?: string;
  _loadedType?: string;
  /** The post shown by address: its type's body and its values */
  @state() _page?: PostPage | null;
  _pageLoads = 0;

  get _m(): PostMessages {
    return { ...DEFAULT_POST_MESSAGES, ...this.messages };
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.addEventListener(POST_STATUS_EVENT, this._onStatus);
    // The renderer (json-render's runtime) loads with the first post a page shows (Q15 on #698):
    // a page without posts loads none of it. `<str-render>` placed before then upgrades after
    void loadRenderer();
  }

  override disconnectedCallback(): void {
    this.removeEventListener(POST_STATUS_EVENT, this._onStatus);
    super.disconnectedCallback();
  }

  _onStatus = (event: Event): void => {
    if (event.target === this) this._status = (event as CustomEvent<PostStatusDetail>).detail;
  };

  /** In view mode with an address or versions and nothing placed inside: the post's page */
  get _isPage(): boolean {
    return this.mode === 'view' && !!(this.address || this.events) && this.children.length === 0;
  }

  override updated(changed: Map<string, unknown>): void {
    // The field frames inside read it (also those of a post page drawn inside this one)
    const was = (name: string) => changed.has(name) && changed.get(name) !== undefined;
    if (was('hideEmpty') || was('hideFields')) {
      for (const frame of this._frames()) frame.requestUpdate();
    }
  }

  /** The field frames drawn in this post, and in the post page it draws itself */
  _frames(): (Element & { requestUpdate(): void })[] {
    const inner = this.shadowRoot?.querySelector('str-render')?.shadowRoot;
    return [
      ...this.querySelectorAll('str-field-frame'),
      ...(inner?.querySelectorAll('str-field-frame') ?? []),
    ] as unknown as (Element & { requestUpdate(): void })[];
  }

  override willUpdate(changed: Map<string, unknown>): void {
    if (
      this._isPage &&
      ['address', 'events', 'shown', 'values', 'postType', 'mode', 'relays'].some((name) =>
        changed.has(name)
      )
    ) {
      void this._loadPage();
      return;
    }
    if (changed.has('postType') && this.postType && this.postType !== this._loadedType) {
      this._loadedType = this.postType;
      this._type = undefined;
      this._typeError = undefined;
      const wanted = this.postType;
      void import('@stufftr/render/byAddress')
        .then(({ loadManifestAt }) => loadManifestAt(wanted, this.relays))
        .then(
          (loaded) => {
            if (this.postType !== wanted) return;
            if (loaded.spec)
              this._type = { spec: loaded.spec, post: loaded.post, output: loaded.output };
            else this._typeError = this._m.typeNotLoaded;
          },
          () => {
            if (this.postType === wanted) this._typeError = this._m.typeNotLoaded;
          }
        );
    }
  }

  /** Loads the post (unless given) and its post type, then its view */
  async _loadPage(): Promise<void> {
    const load = ++this._pageLoads;
    this._page = undefined;
    const { loadPostPage } = await import('@stufftr/render/postPage');
    const page = await loadPostPage({
      address: this.address,
      events: this.events,
      shown: this.shown,
      values: this.values,
      postType: this.postType,
      relays: this.relays,
    });
    if (load === this._pageLoads) this._page = page;
  }

  _submit(): void {
    this.dispatchEvent(new CustomEvent(POST_SUBMIT_EVENT));
  }

  override render() {
    if (this._isPage) return this._pagePart();
    if (this.postType) return this._typePart();
    return html`<div class="post" part="container">
      <slot></slot>
      ${this.mode === 'view' ? nothing : this._publishPart()}
    </div>`;
  }

  _pagePart() {
    const page = this._page;
    if (page === null)
      return html`<p class="str-message str-error" part="error">${this._m.postNotLoaded}</p>`;
    if (!page) return html`<p class="str-hint">${this._m.loading}</p>`;
    return html`<str-compose-linked .relays=${this.relays}>
        <str-render
          .spec=${page.spec}
          .post=${page.post}
          .output=${page.output}
          .host=${{ mode: 'view', event: page.view.event }}
          .state=${{ post: page.view.values }}
        ></str-render>
      </str-compose-linked>
      ${this.thread ? this._threadPart(page.post) : nothing}`;
  }

  /** The event's card after its page: author, menu, comments, reactions; its fields shown above */
  _threadPart(post: NostrPostManifest | undefined) {
    const address = this.address ?? this._page?.view.event.address;
    if (!address) return nothing;
    void import('@stufftr/web/address-view');
    return html`<str-post-address
      thread
      .address=${address}
      .relays=${this.relays}
      .manifest=${post}
      .excludeFields=${post?.fields.map((field) => field.id) ?? []}
      ?editable=${this.editable}
    ></str-post-address>`;
  }

  _typePart() {
    if (this._typeError)
      return html`<p class="str-message str-error" part="error">${this._typeError}</p>`;
    if (!this._type) return html`<p class="str-hint">${this._m.loading}</p>`;
    return html`<str-render
      .spec=${this._type.spec}
      .post=${this._type.post}
      .output=${this._type.output}
      .host=${{ mode: this.mode }}
    ></str-render>`;
  }

  _publishPart() {
    const status = this._status;
    const busy = status?.state === 'publishing';
    const said =
      status?.state === 'published'
        ? this._m.published
        : busy
          ? this._m.publishing
          : status?.message;
    const warnings = this.standardsWarnings;
    return html`<div class="actions">
      ${
        warnings.length > 0
          ? html`<ul class="str-message str-warning" part="message">
            ${warnings.map((issue) => html`<li>${this._m.notStandard(issue)}</li>`)}
          </ul>`
          : nothing
      }
      ${
        said
          ? html`<p
            class="str-message ${status?.state === 'refused' ? 'str-error' : ''}"
            part=${status?.state === 'refused' ? 'error' : 'message'}
            role="status"
          >
            ${said}
          </p>`
          : nothing
      }
      <button
        class="str-button str-filled"
        part="button primary"
        ?disabled=${busy}
        @click=${() => this._submit()}
      >
        ${this.mode === 'edit' ? this._m.saveChanges : this._m.publish}
      </button>
    </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-post-form': StrPostForm;
  }
}
