/**
 * @stufftr/plugin-venue - <str-venue-view>
 *
 * Thin wrapper around <str-geo-view>. Adds:
 *   - Venue name
 *   - OSM entity link (by ID)
 *   - Google Maps link (by place ID)
 *
 * When no venue metadata is present (plain geohash string),
 * delegates entirely to <str-geo-view>.
 */

import {
  getManifest,
  type ManifestReference,
  resolveManifestRef,
} from '@stufftr/manifest/registered';
import type { PostField } from '@stufftr/plugins/types';
import { StrElement, strStyles } from '@stufftr/ui/web';
import { css, html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { html as staticHtml, unsafeStatic } from 'lit/static-html.js';
import { googleMapsPlaceUrl, osmUrl, pageAddress, type VenueData } from '../core';
import { googleEmbedUrl } from '../googleEmbed';
import { googleMapsCidUrl } from '../googleLink';
import { loadVenueFromPage, needsPage } from '../venuePage';
import { canHaveVenuePage } from '../wikiEntity';
import { findVenuePage } from '../wikiSync';
import { DEFAULT_VENUE_VIEW_MESSAGES, type VenueViewMessages } from './venueMessages';

// Ensure <str-geo-view> and <str-wiki-view> are defined
import '@stufftr/plugin-geo/web';
import '@stufftr/wiki/web';
import { actionsFor } from '@stufftr/plugins/actions';

@customElement('str-venue-view')
export class StrVenueView extends StrElement {
  static override styles = [
    ...strStyles,
    css`
    :host {
      display: block;
    }

    .venue-name {
      font-weight: 600;
      font-size: var(--str-text-md);
      color: var(--str-color-success);
      display: flex;
      align-items: center;
      gap: 0.375rem;
      margin-bottom: 0.125rem;
    }

    .venue-action {
      margin-left: auto;
      font-weight: 400;
    }

    .venue-wiki {
      margin-top: 0.5rem;
      font-size: var(--str-text-md);
    }

    .venue-wiki summary {
      cursor: pointer;
      color: var(--str-color-success);
      font-weight: 500;
      margin-bottom: 0.375rem;
    }

    .google-card {
      width: 100%;
      height: 18rem;
      border: 0;
      border-radius: var(--str-radius-sm);
    }

    .venue-links {
      display: flex;
      gap: 0.75rem;
      margin-top: 0.125rem;
    }

    .venue-link {
      font-size: var(--str-text-sm);
      color: var(--str-color-primary);
      text-decoration: none;
    }

    .venue-link:hover {
      text-decoration: underline;
    }

    .osm-badge {
      display: inline-flex;
      align-items: center;
      gap: 0.25rem;
      font-size: var(--str-text-sm);
      color: var(--str-color-on-success-container);
      background: var(--str-color-success-container);
      padding: 0.125rem 0.5rem;
      border-radius: var(--str-radius-full);
    }

  `,
  ];

  /** A venue, or the field's list of them (`geo[]`, #651): several show one view each */
  @property({ type: Object })
  value: VenueData | VenueData[] | string | null = null;

  @property({ type: Object })
  field: PostField | null = null;

  /** Overrides for the user-facing text */
  @property({ attribute: false })
  messages?: Partial<VenueViewMessages>;

  @state() private wikiOpen = false;
  /**
   * The page of a venue the post doesn't link, looked up by its ids when the row is opened:
   * 'looking', then the page or null (none)
   */
  @state() private _foundPage?: { pubkey: string; dTag: string } | null | 'looking';

  private get m(): VenueViewMessages {
    return { ...DEFAULT_VENUE_VIEW_MESSAGES, ...this.messages };
  }

  /** The place of a link-only venue, loaded from its venue page */
  @state() private _fromPage?: VenueData;
  private _loadingFor?: unknown;

  override willUpdate(changed: Map<string, unknown>): void {
    if (!changed.has('value')) return;
    // A list of one venue shows as that venue
    if (Array.isArray(this.value) && this.value.length <= 1) this.value = this.value[0] ?? null;
    this._fromPage = undefined;
    this._foundPage = undefined;
    const value = this.value;
    if (!needsPage(value) || !this.field || value === this._loadingFor) return;
    this._loadingFor = value;
    void loadVenueFromPage(value, this.field).then((loaded) => {
      if (this.value === value && loaded.geohash) this._fromPage = loaded;
    });
  }

  render() {
    if (!this.value) {
      return html`<span>No location</span>`;
    }

    if (Array.isArray(this.value)) {
      const one: PostField | null = this.field && { ...this.field, type: 'geo' };
      return this.value.map(
        (venue) =>
          html`<str-venue-view .value=${venue} .field=${one} .messages=${this.messages}></str-venue-view>`
      );
    }

    // Plain geohash string → delegate entirely to geo view
    if (typeof this.value === 'string') {
      return html`<str-geo-view .value=${this.value} .field=${this.field}></str-geo-view>`;
    }

    // A link-only venue: its place comes from its page, once loaded
    const v = this._fromPage ?? (this.value as VenueData);

    return html`
      ${
        v.name
          ? html`<div class="venue-name">
              📍 ${v.name}
              ${this._renderActions(v)}
            </div>`
          : nothing
      }
      ${
        v.osmType && v.osmId
          ? html`<span class="osm-badge">OSM ${v.osmType}:${v.osmId}</span>`
          : nothing
      }

      ${
        // A country has no published area to show
        v.geohash
          ? html`<str-geo-view .value=${v.geohash} .field=${this.field}></str-geo-view>`
          : nothing
      }

      ${this.renderVenueLinks(v)}
      ${this.renderWikiPage(v)}
      ${this._renderGoogleCard(v)}
    `;
  }

  /** Google's place card (Maps Embed API, the app's key); the iframe loads only when opened */
  @state() private _googleOpen = false;

  private _renderGoogleCard(v: VenueData) {
    const url = googleEmbedUrl(v);
    if (!url) return nothing;
    return html`
      <details class="venue-wiki" @toggle=${(e: Event) => {
        this._googleOpen = (e.target as HTMLDetailsElement).open;
      }}>
        <summary>${this.m.googleCard}</summary>
        ${
          this._googleOpen
            ? html`<iframe class="google-card" src=${url} title=${this.m.googleCard} loading="lazy"
                referrerpolicy="no-referrer-when-downgrade" allowfullscreen></iframe>`
            : nothing
        }
      </details>
    `;
  }

  /**
   * Plugins' controls for the venue's entity type (`actionsFor` at `event-header`), like
   * <str-wiki-view> shows them, e.g. Save to lists when the type has `wikiConfig.lists`
   */
  private _renderActions(v: VenueData) {
    if (!v.wikiEntity) return nothing;
    const ref = this.field?.input?.wikiEntity as ManifestReference | undefined;
    const manifest = getManifest(ref);
    if (!manifest && ref) {
      void resolveManifestRef(ref).then((found) => found && this.requestUpdate());
    }
    if (!manifest) return nothing;
    return actionsFor('event-header', manifest).flatMap((action) => {
      if (!action.tagName) return [];
      const tag = unsafeStatic(action.tagName);
      return staticHtml`<${tag}
        class="venue-action"
        .target=${pageAddress(v)}
        .manifest=${manifest}
      ></${tag}>`;
    });
  }

  /**
   * Whether the venue may have a page: the post links one, or the field's venues get pages
   * (`input?.wikiEntity`) and this one has ids to find it by
   */
  private _mayHavePage(v: VenueData): boolean {
    if (v.wikiEntity) return true;
    return !!this.field?.input?.wikiEntity && canHaveVenuePage(v);
  }

  /** Opened: the linked page, else the venue's page looked up by its ids (once) */
  private _onWikiToggle(open: boolean, v: VenueData): void {
    this.wikiOpen = open;
    if (!open || v.wikiEntity || this._foundPage !== undefined) return;
    this._foundPage = 'looking';
    void findVenuePage(v).then((page) => {
      if (this.value === v || this._fromPage === v) this._foundPage = page ?? null;
    });
  }

  /** The venue's wiki page, loaded only when opened (feeds show many posts) */
  private renderWikiPage(v: VenueData) {
    if (!this._mayHavePage(v)) return nothing;
    const ref = this.field?.input?.wikiEntity as ManifestReference | undefined;
    const known = getManifest(ref);
    // A published manifest's address: fetch it once; unknown manifests show the article text
    if (!known && ref && this.wikiOpen) {
      void resolveManifestRef(ref).then((manifest) => manifest && this.requestUpdate());
    }
    const found = this._foundPage;
    const page = v.wikiEntity ?? (found && found !== 'looking' ? found : undefined);
    const body = page
      ? html`<str-wiki-view .manifest=${known} .entityId=${page.dTag}></str-wiki-view>`
      : html`<p class="str-hint">${found === 'looking' ? this.m.wikiPageLooking : this.m.wikiPageNone}</p>`;
    return html`
      <details
        class="venue-wiki"
        @toggle=${(e: Event) => this._onWikiToggle((e.target as HTMLDetailsElement).open, v)}
      >
        <summary>${this.m.wikiPage}</summary>
        ${this.wikiOpen ? body : nothing}
      </details>
    `;
  }

  private renderVenueLinks(v: VenueData) {
    const osmType = v.osmType;
    const osmId = v.osmId;
    // A Places ID, else the CID of a pasted Google Maps link
    const googleUrl = v.googlePlaceId
      ? googleMapsPlaceUrl(v.googlePlaceId)
      : v.googleCid && googleMapsCidUrl(v.googleCid);
    const hasOsmLink = !!(osmType && osmId);
    if (!hasOsmLink && !googleUrl) return nothing;

    return html`
      <div class="venue-links">
        ${
          hasOsmLink
            ? html`<a
              class="venue-link"
              href="${osmUrl(osmType, osmId)}"
              target="_blank"
              rel="noopener"
              >${this.m.viewOnOsm}</a
            >`
            : nothing
        }
        ${
          googleUrl
            ? html`<a
              class="venue-link"
              href="${googleUrl}"
              target="_blank"
              rel="noopener"
              >${this.m.googleMaps}</a
            >`
            : nothing
        }
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-venue-view': StrVenueView;
  }
}
