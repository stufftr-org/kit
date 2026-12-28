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
import type { ThingId } from '@stufftr/manifest/things';
import {
  googleMapsCidUrl,
  googleMapsPlaceUrl,
  googleMapsUrl,
  osmPointUrl,
  osmUrl,
} from '@stufftr/map';
import { fitGoogleCard } from '@stufftr/map/browser';
import { decodeGeohash } from '@stufftr/plugin-geo';
import type { PostField } from '@stufftr/plugins/types';
import { icon, StrElement, strStyles } from '@stufftr/ui/web';
import { drawingRender, postsAround } from '@stufftr/web/posts-around';
import type { CreatedEntity } from '@stufftr/wiki';
import { html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { ref } from 'lit/directives/ref.js';
import { html as staticHtml, unsafeStatic } from 'lit/static-html.js';
import type { VenueData } from '../core';
import { googleEmbedUrl } from '../googleEmbed';
import { idsOfVenue, venueIds } from '../venueIds';
import { loadVenueFromPage, needsPage } from '../venuePage';
import { canHaveVenuePage } from '../wikiEntity';
import { findVenuePage } from '../wikiSync';
import { whenOnScreen } from './onScreen';
import { canDraftPages } from './pageDraft';
import { DEFAULT_VENUE_VIEW_MESSAGES, type VenueViewMessages } from './venueMessages';
import { venueViewStyles } from './viewStyles';

// Ensure <str-geo-view> and <str-wiki-page> are defined
import '@stufftr/plugin-geo/web';
import '@stufftr/wiki/web';
import { actionsFor } from '@stufftr/plugins/actions';

@customElement('str-venue-view')
export class StrVenueView extends StrElement {
  static override styles = [...strStyles, venueViewStyles];

  /** A venue, or the field's list of them (`geo[]`, #651): several show one view each */
  @property({ type: Object })
  value: VenueData | VenueData[] | string | null = null;

  @property({ type: Object })
  field: PostField | null = null;

  /**
   * The venue is of a public post (the field's frame says so): its page is looked up by itself.
   * Else, e.g. in a private space, only when the reader opens the row: relays would learn the place
   */
  @property({ attribute: false })
  isPublic = false;

  /** Overrides for the user-facing text */
  @property({ attribute: false })
  messages?: Partial<VenueViewMessages>;

  @state() private wikiOpen = false;
  /**
   * The page of a venue the post doesn't link, looked up by its ids; null: none. Of a public
   * post once the view is on screen (feeds show many): the row shows only when there is one (#705)
   */
  @state() private _foundPage?: { pubkey: string; dTag: string } | null;
  private _lookedFor?: unknown;
  private _stopWaiting?: () => void;

  private get m(): VenueViewMessages {
    return { ...DEFAULT_VENUE_VIEW_MESSAGES, ...this.messages };
  }

  /** The name of a place the post gives only the id of, e.g. a photo's (ADR-0032) */
  @state() private _name?: string;

  /** The place of a link-only venue, loaded from its venue page */
  @state() private _fromPage?: VenueData;
  private _loadingFor?: unknown;

  override willUpdate(changed: Map<string, unknown>): void {
    if (!changed.has('value')) return;
    // A list of one venue shows as that venue
    if (Array.isArray(this.value) && this.value.length <= 1) this.value = this.value[0] ?? null;
    // The card drew the same place again: what was found of it stays
    const before = changed.get('value') as typeof this.value;
    if (before && JSON.stringify(before) === JSON.stringify(this.value)) {
      this.value = before;
      return;
    }
    this._fromPage = undefined;
    this._foundPage = undefined;
    this._name = undefined;
    const value = this.value;
    if (!needsPage(value) || !this.field || value === this._loadingFor) return;
    this._loadingFor = value;
    void loadVenueFromPage(value, this.field).then((loaded) => {
      if (this.value === value && loaded.geohash) this._fromPage = loaded;
    });
  }

  override render() {
    if (!this.value) {
      return html`<span>No location</span>`;
    }

    if (Array.isArray(this.value)) {
      const one: PostField | null = this.field && { ...this.field, type: 'geo' };
      return this.value.map(
        (venue) =>
          html`<str-venue-view .value=${venue} .field=${one} .messages=${this.messages} .isPublic=${this.isPublic}></str-venue-view>`
      );
    }

    // Plain geohash string → delegate entirely to geo view
    if (typeof this.value === 'string') {
      return html`<str-geo-view .value=${this.value} .field=${this.field}></str-geo-view>`;
    }

    // A link-only venue: its place comes from its page, once loaded
    const known = this._fromPage ?? (this.value as VenueData);
    const v = !known.name && this._name ? { ...known, name: this._name } : known;

    return html`
      <div class="place">
        ${
          v.name
            ? html`<div class="venue-name">
                <span class="venue-pin">${icon('location')}</span>
                <span>${v.name}</span>
                ${this._renderActions(v)}
              </div>`
            : nothing
        }
        ${this.renderVenueLinks(v)}
        ${this._renderDetails(v)}
        ${this.renderWikiPage(v)}
        ${this._renderDraft(v)}
        ${this._renderGoogleCard(v)}
      </div>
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
            ? html`<div class="google-card" ${ref(fitGoogleCard)}><iframe src=${url} title=${this.m.googleCard} loading="lazy"
                referrerpolicy="no-referrer-when-downgrade" allowfullscreen></iframe></div>`
            : nothing
        }
      </details>
    `;
  }

  /**
   * Plugins' controls for the venue's entity type (`actionsFor` at `event-header`), like
   * a wiki page's header shows them, e.g. Save to lists when the type has `lists`. Without a page
   * those that take the place by its id (`takesIds`), of a public post only: Save asks relays about it
   */
  private _renderActions(v: VenueData) {
    const page = v.wikiEntity ?? this._foundPage;
    const [place, ...others] = page || !this.isPublic ? [] : idsOfVenue(v, true);
    if (!page && !place) return nothing;
    const target = page ? `30818:${page.pubkey}:${page.dTag}` : place?.id;
    const ref = this.field?.input?.wikiEntity as ManifestReference | undefined;
    const manifest = getManifest(ref);
    if (!manifest && ref) {
      void resolveManifestRef(ref).then((found) => found && this.requestUpdate());
    }
    if (!manifest) return nothing;
    return actionsFor('event-header', manifest).flatMap((action) => {
      if (!action.tagName || (!page && !action.takesIds)) return [];
      const tag = unsafeStatic(action.tagName);
      return staticHtml`<${tag}
        class="venue-action"
        .target=${target}
        .url=${place?.url}
        .others=${others}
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

  /** Looks a venue's page up once it is on screen, unless the post links it */
  override updated(): void {
    const v = this._fromPage ?? this.value;
    if (!this.isPublic || !v || typeof v !== 'object' || Array.isArray(v)) return;
    if (v === this._lookedFor) return;
    this._stopWaiting?.();
    this._lookedFor = v;
    const maybePage = !v.wikiEntity && this._mayHavePage(v);
    const id = v.name || v.wikiEntity ? undefined : idsOfVenue(v, true)[0];
    if (!maybePage && !id) return;
    this._stopWaiting = whenOnScreen(this, () => {
      if (maybePage) this._lookUp(v);
      if (id) void this._lookUpName(v, id);
    });
  }

  private async _lookUpName(v: VenueData, id: ThingId): Promise<void> {
    const found = await venueIds.describe?.([id]);
    if (this._lookedFor === v) this._name = found?.get(id.id)?.title;
  }

  private _lookUp(v: VenueData): void {
    this._lookedFor = v;
    void findVenuePage(v).then((page) => {
      if (this._lookedFor === v) this._foundPage = page ?? null;
    });
  }

  private _onWikiToggle(open: boolean, v: VenueData): void {
    this.wikiOpen = open;
    if (open && !v.wikiEntity && !this._foundPage && v !== this._lookedFor) this._lookUp(v);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this._stopWaiting?.();
    // Moved to another place in the page: waited for again
    if (!this._foundPage) this._lookedFor = undefined;
  }

  /** The venue's wiki page, loaded only when opened (feeds show many posts) */
  private renderWikiPage(v: VenueData) {
    const page = v.wikiEntity ?? this._foundPage;
    if (!page && (this.isPublic || !this._mayHavePage(v))) return nothing;
    const ref = this.field?.input?.wikiEntity as ManifestReference | undefined;
    const known = getManifest(ref);
    // A published manifest's address: fetch it once; unknown manifests show the article text
    if (!known && ref && this.wikiOpen) {
      void resolveManifestRef(ref).then((manifest) => manifest && this.requestUpdate());
    }
    const body = page
      ? html`<str-wiki-page
          .postType=${typeof ref === 'string' ? ref : undefined}
          .entityId=${page.dTag}
        ></str-wiki-page>`
      : html`<p class="str-hint">${this._foundPage === null ? this.m.wikiPageNone : this.m.wikiPageLooking}</p>`;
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

  /**
   * On a card its reader may edit (`editable`), in an app with AI fill: a page for a place that has
   * none. Not of a private post: its page would tell of the place
   */
  private _renderDraft(v: VenueData) {
    const reference = this.field?.input?.wikiEntity as ManifestReference | undefined;
    const isOffered =
      reference &&
      this.isPublic &&
      this._foundPage === null &&
      canDraftPages() &&
      drawingRender(this)?.host?.mode === 'view' &&
      postsAround<Element & { editable?: boolean }>(this).some((post) => post.editable);
    if (!isOffered) return nothing;
    return html`<div class="venue-draft">
      <span class="str-hint">${this.m.wikiPageNone}</span>
      <str-venue-page-draft
        .place=${v}
        .reference=${reference}
        @wiki-entity-created=${(e: CustomEvent<CreatedEntity>) => {
          e.stopPropagation();
          this._foundPage = e.detail;
        }}
      ></str-venue-page-draft>
    </div>`;
  }

  private _renderDetails(v: VenueData) {
    const coords = v.geohash ? decodeGeohash(v.geohash) : undefined;
    const parts = [
      v.geohash ? v.geohash : '',
      coords ? `${coords.lat.toFixed(5)}, ${coords.lon.toFixed(5)}` : '',
      v.osmType && v.osmId ? `OSM ${v.osmType}:${v.osmId}` : '',
    ].filter(Boolean);
    if (parts.length === 0) return nothing;
    return html`
      <details class="venue-details">
        <summary>${this.m.mapDetails}</summary>
        <div class="venue-meta">${parts.join(' · ')}</div>
      </details>
    `;
  }

  private renderVenueLinks(v: VenueData) {
    const coords = v.geohash ? decodeGeohash(v.geohash) : undefined;
    const osmHref =
      v.osmType && v.osmId
        ? osmUrl(v.osmType, v.osmId)
        : coords
          ? osmPointUrl(coords.lat, coords.lon, 15)
          : undefined;
    // A Places ID, else the CID of a pasted Google Maps link, else decoded coordinates
    const googleUrl = v.googlePlaceId
      ? googleMapsPlaceUrl(v.googlePlaceId, v.name)
      : v.googleCid
        ? googleMapsCidUrl(v.googleCid)
        : coords
          ? googleMapsUrl(coords.lat, coords.lon)
          : undefined;
    if (!osmHref && !googleUrl) return nothing;

    return html`
      <div class="venue-links">
        ${
          osmHref
            ? html`<a
                class="str-chip venue-link"
                part="chip"
                href=${osmHref}
                target="_blank"
                rel="noopener noreferrer"
                >${this.m.viewOnOsm} ${icon('openInNew')}</a
              >`
            : nothing
        }
        ${
          googleUrl
            ? html`<a
                class="str-chip venue-link"
                part="chip"
                href=${googleUrl}
                target="_blank"
                rel="noopener noreferrer"
                >${this.m.googleMaps} ${icon('openInNew')}</a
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
