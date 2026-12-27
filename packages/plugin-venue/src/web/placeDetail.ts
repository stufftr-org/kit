/**
 * <str-place-detail>: a place as its entity page: its facts, wiki versions, photos, reviews with
 * their numbers and events, as its entity type (`post-type`, e.g. a venue page's manifest) lays
 * them out. The place: `.place` (a venue field's value) with `.facts`, `.ids` (`osm:node:1`,
 * `gplace:…`), or `address`, its wiki page. One without a page is drawn the same way from
 * OpenStreetMap, with a button to create it (`placePage`).
 *
 * Draws with `StrPost`, which the app registers (`@stufftr/web/components`); nothing without it.
 * Fires `str-place-detail-ready` (`{ drawn, page, missing }`: `page` its wiki page's address, if it has
 * one; `missing` the `.facts` that page doesn't say). Parts: `button`.
 */

import { resolveManifestRef } from '@stufftr/manifest/registered';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import { loadComponent } from '@stufftr/plugins/components';
import { StrElement, strStyles } from '@stufftr/ui/web';
import {
  buildWikiATag,
  type CreatedEntity,
  forgetWikiPages,
  registerWikiDraft,
} from '@stufftr/wiki';
import { css, html } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { html as staticHtml, unsafeStatic } from 'lit/static-html.js';
import type { VenueData } from '../core';
import {
  asWikiEvent,
  missingFacts,
  type PlaceFacts,
  type PlacePage,
  placePage,
  venueFromIds,
} from '../placeDetail';
import { DEFAULT_PLACE_DETAIL_MESSAGES, type PlaceDetailMessages } from './placeDetailMessages';
import './entityCreate';

/** `StrPost`'s id in the component registry */
const POST = 'str-post';

/** What `StrPost` tells of the page it loaded (`str-post-loaded`) */
interface LoadedPost {
  found: boolean;
  manifest?: NostrPostManifest;
  values?: Record<string, unknown>;
}

@customElement('str-place-detail')
export class StrPlaceDetail extends StrElement {
  static override styles = [
    ...strStyles,
    css`
      :host {
        display: block;
        /* In a card or column: its facts across it, not beside the text */
        --str-wiki-infobox-float: none;
        --str-wiki-infobox-width: 100%;
        --str-wiki-infobox-margin: 0;
      }
      :host([hidden]) { display: none; }
      .no-page { display: flex; flex-wrap: wrap; align-items: center; gap: var(--str-space-2); }
    `,
  ];

  @property({ attribute: false }) place?: VenueData;
  /** What the app knows of it beyond the venue; OpenStreetMap's data wins */
  @property({ attribute: false }) facts?: PlaceFacts;
  /** Its ids, instead of `place`, e.g. a map's `links` output; one from OpenStreetMap is needed */
  @property({ attribute: false }) ids?: string[];
  /** Its wiki page, when known */
  @property() address?: string;
  /** The entity type (its manifest's id or address) of a place without a page */
  @property({ attribute: 'post-type' }) postType?: string;
  @property({ attribute: false }) relays?: string[];
  /** Only a private post tells of the place: relays its entity type names never learn it (#727) */
  @property({ attribute: false }) isPrivate = false;
  @property({ attribute: false }) messages?: Partial<PlaceDetailMessages>;

  /** null: nothing to draw */
  @state() _found?: PlacePage | null;
  @state() _tag?: string;
  @state() _creating = false;
  _manifest?: NostrPostManifest;
  _loads = 0;
  _dropDraft?: () => void;

  get _m(): PlaceDetailMessages {
    return { ...DEFAULT_PLACE_DETAIL_MESSAGES, ...this.messages };
  }

  override connectedCallback(): void {
    super.connectedCallback();
    // Moved in the page: its draft was dropped
    if (this.hasUpdated) void this._load(this.address);
  }

  override disconnectedCallback(): void {
    this._dropDraft?.();
    this._dropDraft = undefined;
    super.disconnectedCallback();
  }

  override willUpdate(changed: Map<string, unknown>): void {
    if (
      ['place', 'facts', 'ids', 'address', 'postType', 'relays'].some((name) => changed.has(name))
    )
      void this._load(this.address);
  }

  async _find(address: string | undefined): Promise<PlacePage | undefined> {
    if (address) return { kind: 'page', address };
    const venue = this.place ?? (await venueFromIds(this.ids ?? []));
    if (!venue) return undefined;
    this._manifest = this.postType
      ? await resolveManifestRef(this.postType, this.relays).catch(() => undefined)
      : undefined;
    return placePage(venue, {
      manifest: this._manifest,
      facts: this.facts,
      relays: this.relays,
    });
  }

  async _load(address?: string): Promise<void> {
    const load = ++this._loads;
    this._found = undefined;
    this._creating = false;
    const [post, found] = await Promise.all([
      loadComponent(POST).catch(() => undefined),
      this._find(address).catch(() => undefined),
    ]);
    if (load !== this._loads || !this.isConnected) return;
    this._dropDraft?.();
    this._dropDraft =
      found?.kind === 'draft' ? registerWikiDraft(asWikiEvent(found.event)) : undefined;
    this._tag = post?.tagName;
    this._found = (post?.tagName && found) || null;
    if (!this._found) this._ready(false);
  }

  /** `drawn`: the page is there, or a draft; only StrPost knows, its post type may not load */
  _ready(drawn: boolean, missing: string[] = []): void {
    const page = this._found?.kind === 'page' ? this._found.address : undefined;
    this.dispatchEvent(
      new CustomEvent('str-place-detail-ready', { detail: { drawn, page, missing } })
    );
  }

  _loaded(event: CustomEvent<LoadedPost>): void {
    const { found, manifest, values } = event.detail;
    if (!found) this._found = null;
    this._ready(found, found ? missingFacts(this.facts ?? {}, manifest, values) : []);
  }

  _created(event: CustomEvent<CreatedEntity>): void {
    event.stopPropagation();
    const { pubkey, dTag } = event.detail;
    forgetWikiPages();
    void this._load(buildWikiATag(pubkey, dTag));
  }

  _renderCreate(venue: VenueData) {
    if (!this._creating)
      return html`<p class="str-hint no-page">${this._m.noPage}
        <button type="button" class="str-button str-small" part="button" @click=${() => {
          this._creating = true;
        }}>${this._m.createPage}</button>
        <str-venue-page-draft
          .place=${venue}
          .reference=${this.postType}
          .relays=${this.relays}
          @wiki-entity-created=${this._created}
        ></str-venue-page-draft></p>`;
    return html`<str-venue-entity-create
      .place=${venue}
      .manifest=${this._manifest}
      .reference=${this.postType}
      @wiki-entity-created=${this._created}
    ></str-venue-entity-create>`;
  }

  override render() {
    const found = this._found;
    if (found === undefined) return html`<p class="str-hint" role="status">${this._m.loading}</p>`;
    if (found === null || !this._tag) return html`<p class="str-hint">${this._m.notFound}</p>`;
    const tag = unsafeStatic(this._tag);
    // The page's body without a card around it: this is part of one already
    const hideParts = ['card'];
    if (found.kind === 'page')
      return staticHtml`<${tag} mode="view" .address=${found.address} .isPrivate=${this.isPrivate} @str-post-loaded=${this._loaded} .hideParts=${hideParts} .relays=${this.relays}></${tag}>`;
    return html`${this._renderCreate(found.venue)}
      ${staticHtml`<${tag} mode="view" .events=${[found.event]} .postType=${this.postType}
        .linkValue=${found.venue} .isPrivate=${this.isPrivate} @str-post-loaded=${this._loaded} .hideParts=${hideParts} .relays=${this.relays}></${tag}>`}`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-place-detail': StrPlaceDetail;
  }
}
