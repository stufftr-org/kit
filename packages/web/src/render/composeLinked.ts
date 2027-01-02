/**
 * @stufftr/web/render - `composeLinked` (#698) in the browser: `<str-render>`'s default handler
 * dispatches `str-compose-linked` with what to compose; `<str-compose-linked>`, around the lists
 * of an entity page, opens that post type's `StrPost` composing in a dialog: pages with a field (`to`) fill
 * it, ticked or not as `checked` says (the author changes them in the form); pages without one are
 * checkboxes, each ticked one an `a` tag.
 */

import { resolveManifestRef } from '@stufftr/manifest/registered';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import { loadPageNames } from '@stufftr/posts';
import type { ActionHandler } from '@stufftr/render/specTypes';
import { StrElement, strStyles } from '@stufftr/ui/web';
import '@stufftr/ui/web/dialog';
import './postElement';
import {
  COMPOSE_LINKED_EVENT,
  type ComposeLinkedRequest,
  composeLinkedPrefill,
  composeLinkedRequest,
  composeLinkedTags,
  type LinkedPage,
} from '@stufftr/render/composeLinked';
import type { HostState } from '@stufftr/render/runtime';
import { html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import {
  type ComposeLinkedMessages,
  DEFAULT_COMPOSE_LINKED_MESSAGES,
} from './composeLinkedMessages';
import { refreshLists } from './dashboardPublished';
import type { StrRender } from './renderElement';

/**
 * `<str-render>`'s handler of `composeLinked`: dispatches `str-compose-linked` from `target` with
 * the request; throws (an action failure) when the params or the viewed post are missing. `values`
 * are the viewed post's (its scope's `/post`)
 */
export const composeLinkedHandler =
  (
    target: EventTarget,
    host: () => HostState | undefined,
    values: () => Record<string, unknown> | undefined = () => undefined
  ): ActionHandler =>
  (params) => {
    const request = composeLinkedRequest(params, host(), values());
    if (typeof request === 'string') throw new Error(request);
    target.dispatchEvent(
      new CustomEvent<ComposeLinkedRequest>(COMPOSE_LINKED_EVENT, {
        detail: request,
        bubbles: true,
        composed: true,
      })
    );
  };

@customElement('str-compose-linked')
export class StrComposeLinked extends StrElement {
  static override styles = [...strStyles];

  /** Relays to look up a post type named by address, and to publish to */
  @property({ attribute: false }) relays?: string[];
  @property({ attribute: false }) messages: Partial<ComposeLinkedMessages> = {};

  @state() _request?: ComposeLinkedRequest;
  /** The post type once looked up; null when it wasn't found */
  @state() _post?: NostrPostManifest | null;
  @state() _queued = false;
  /** The pages without a field the author ticked */
  @state() _ticked = new Set<string>();
  @state() _names = new Map<string, string>();

  get _m(): ComposeLinkedMessages {
    return { ...DEFAULT_COMPOSE_LINKED_MESSAGES, ...this.messages };
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.addEventListener(COMPOSE_LINKED_EVENT, this._onRequest);
  }

  override disconnectedCallback(): void {
    this.removeEventListener(COMPOSE_LINKED_EVENT, this._onRequest);
    super.disconnectedCallback();
  }

  /** Opens the composer for a request, as `<str-render>` dispatches it inside */
  _onRequest = (event: Event): void => {
    const request = (event as CustomEvent<ComposeLinkedRequest>).detail;
    event.stopPropagation();
    void this.open(request);
  };

  /** Opens the composer of `request.manifest`, linking the request's pages */
  async open(request: ComposeLinkedRequest): Promise<void> {
    this._request = request;
    this._post = undefined;
    this._queued = false;
    this._ticked = new Set(request.pages.filter((p) => p.checked).map((p) => p.link));
    const offered = request.pages.filter((p) => !p.to).map((p) => p.link);
    const named = (names: Map<string, string>) => {
      if (this._request === request) this._names = names;
    };
    // The names are a nicety: a relay error leaves the links as they are
    void loadPageNames(offered, { relays: this.relays, onNames: named })
      .then(named)
      .catch(() => undefined);
    const post = await this._postType(request.manifest).catch(() => undefined);
    if (this._request === request) this._post = post ?? null;
  }

  /** By address, or by its id: the app's, else any author's, as the StrPost composing it finds it */
  async _postType(ref: string): Promise<NostrPostManifest | undefined> {
    const registered = await resolveManifestRef(ref, this.relays);
    if (registered) return registered;
    const { loadManifestAt } = await import('@stufftr/render/byAddress');
    return (await loadManifestAt(ref, this.relays)).post;
  }

  _tick(link: string, on: boolean): void {
    const ticked = new Set(this._ticked);
    if (on) ticked.add(link);
    else ticked.delete(link);
    this._ticked = ticked;
  }

  /** "Also show on": the pages without a field, as checkboxes */
  _renderPages(pages: LinkedPage[]) {
    const offered = pages.filter((p) => !p.to);
    if (offered.length === 0) return nothing;
    return html`<fieldset class="also" part="also">
      <legend class="str-label">${this._m.alsoShowOn}</legend>
      ${offered.map(
        (page) => html`<label class="also-page">
          <input
            type="checkbox"
            class="str-checkbox"
            .checked=${this._ticked.has(page.link)}
            @change=${(e: Event) => this._tick(page.link, (e.target as HTMLInputElement).checked)}
          />
          ${this._names.get(page.link) ?? page.link}
        </label>`
      )}
    </fieldset>`;
  }

  /** The new post shows in the page's lists, which are beside the form and don't hear of it */
  _published(): void {
    this._close();
    for (const render of this.querySelectorAll('str-render')) refreshLists(render as StrRender);
  }

  _close(): void {
    this._request = undefined;
    this._post = undefined;
  }

  _renderBody() {
    const m = this._m;
    const request = this._request;
    if (!request) return nothing;
    if (this._post === undefined)
      return html`<p class="str-message" part="message">${m.loading}</p>`;
    if (this._post === null)
      return html`<p class="str-message str-error" part="error">${m.notFound}</p>`;
    return html`${this._renderPages(request.pages)}
      <str-post
      mode="compose"
      .postType=${request.manifest}
      .relays=${this.relays}
      .values=${composeLinkedPrefill(this._post, request.pages, undefined, request.copied)}
      .extraTags=${composeLinkedTags(request.pages, this._ticked) || undefined}
      @str-post-published=${() => this._published()}
      @str-post-queued=${() => {
        this._close();
        this._queued = true;
      }}
    ></str-post>`;
  }

  override render() {
    const m = this._m;
    const name = this._post?.metadata?.name ?? this._request?.manifest ?? '';
    return html`<slot></slot>
      ${
        this._queued
          ? html`<p class="str-message str-info" part="message" role="status">${m.queued}</p>`
          : nothing
      }
      <str-dialog
        exportparts="dialog, header, button"
        ?open=${!!this._request}
        heading=${m.heading(name)}
        .messages=${{ close: m.close }}
        @close=${() => this._close()}
      >
        ${this._renderBody()}
      </str-dialog>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-compose-linked': StrComposeLinked;
  }
}
