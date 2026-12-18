/**
 * @stufftr/render/web - <str-post-form>: the element of `StrPost` (#695). `<str-render>` places
 * the post's fields inside it and keeps their values in the post's scope; this element adds what
 * a post has around them:
 *
 * - in compose and edit mode, the Publish button (`str-post-submit`, which `<str-render>` turns
 *   into the post's `submit`: `publish` unless `on.submit` says otherwise) and how publishing goes;
 * - in view mode with an `address` and nothing inside, the post at that address;
 * - with `postType`, that post type's body, loaded and drawn in its own `<str-render>`.
 */

import type { Spec } from '@json-render/core';
import type { ActionOutput } from '@stufftr/manifest/actionTypes';
import type { Template } from '@stufftr/manifest/template';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import { StrElement, strStyles } from '@stufftr/ui/web';
import { html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { loadManifestAt } from '../byAddress';
import type { RenderMode } from '../components';
import { DEFAULT_POST_MESSAGES, type PostMessages } from './postMessages';
import { postStyles } from './postStyles';
import { POST_STATUS_EVENT, type PostStatusDetail } from './renderPost';
import './renderElement';

/** What `<str-post-form>` fires when its Publish button is pressed */
export const POST_SUBMIT_EVENT = 'str-post-submit';

@customElement('str-post-form')
export class StrPostForm extends StrElement {
  static override styles = [...strStyles, postStyles];

  @property({ attribute: false }) mode: RenderMode = 'compose';
  /** A post type to load and draw (its manifest's address) */
  @property() postType?: string;
  /** In view mode, the post at this address (when nothing is placed inside) */
  @property() address?: string;
  @property({ type: Boolean }) thread = false;
  @property({ type: Boolean }) hideSections = false;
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

  @state() _status?: PostStatusDetail;
  @state() _type?: { spec: Spec; post?: NostrPostManifest; output?: ActionOutput };
  @state() _typeError?: string;
  _loadedType?: string;

  get _m(): PostMessages {
    return { ...DEFAULT_POST_MESSAGES, ...this.messages };
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.addEventListener(POST_STATUS_EVENT, this._onStatus);
  }

  override disconnectedCallback(): void {
    this.removeEventListener(POST_STATUS_EVENT, this._onStatus);
    super.disconnectedCallback();
  }

  _onStatus = (event: Event): void => {
    if (event.target === this) this._status = (event as CustomEvent<PostStatusDetail>).detail;
  };

  override willUpdate(changed: Map<string, unknown>): void {
    if (changed.has('postType') && this.postType && this.postType !== this._loadedType) {
      this._loadedType = this.postType;
      this._type = undefined;
      this._typeError = undefined;
      const wanted = this.postType;
      void loadManifestAt(wanted, this.relays).then(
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

  _submit(): void {
    this.dispatchEvent(new CustomEvent(POST_SUBMIT_EVENT));
  }

  override render() {
    if (this.postType) return this._typePart();
    const own = this.children.length > 0;
    if (this.mode === 'view' && this.address && !own) {
      void import('@stufftr/web/address-view');
      return html`<str-post-address
        .address=${this.address}
        .relays=${this.relays}
        ?thread=${this.thread}
        ?hide-sections=${this.hideSections}
      ></str-post-address>`;
    }
    return html`<div class="post" part="container">
      <slot></slot>
      ${this.mode === 'view' ? nothing : this._publishPart()}
    </div>`;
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
    return html`<div class="actions">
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
