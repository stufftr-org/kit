/**
 * <str-map>: places from `.sources` (`nostrSource`, `overpassSource`, `listSource`, your own) on
 * one map, with search, the user's position, sources to switch on and off, and an open place's
 * card. `mode="pick"` chooses a point instead (`.point`, `str-map-point`).
 *
 * Its state is a `MapStore`: its own from the properties, or yours in `.store`, e.g. to show the
 * same places in a list beside it. Events: see `MapEventDetails`. Slots: `detail` (instead of the
 * card), `actions` and `reviews` (in the card), `controls` (beside the search).
 */

import { geohashesForBounds } from '@stufftr/core/helpers/geoArea';
import type { GeoCoordinates } from '@stufftr/core/helpers/geohash';
import { icon, StrElement, strStyles } from '@stufftr/ui/web';
import { html, nothing, type PropertyValues, unsafeCSS } from 'lit';
import { customElement, property, query, state } from 'lit/decorators.js';
import { ref } from 'lit/directives/ref.js';
import { styleMap } from 'lit/directives/style-map.js';
import { closeOnLeave } from '../browser/closeOnLeave';
import type { MapOptions } from '../browser/leafletMap';
import { locateUser } from '../browser/locate';
import { mapCss } from '../browser/mapCss';
import { type MountedMap, mountMap } from '../browser/mountMap';
import { loadMapSettings } from '../browser/userSettings';
import { type MapItem, openPlaceIds } from '../mapItem';
import { DEFAULT_MAP_MESSAGES, type MapMessages } from '../mapMessages';
import type { MapSource } from '../mapSource';
import { createMapStore, type MapState, type MapStore } from '../mapStore';
import type { MapLink } from '../mapView';
import { chooseSelected } from '../pickMode';
import { findPlacePage } from '../placePage';
import type { SearchProvider } from '../placeSearch';
import { sourceStatus } from '../searchResults';
import { mapEvent } from './mapEvents';
import './mapSearch';
import './placeCard';

@customElement('str-map')
export class StrMap extends StrElement {
  static override styles = [
    ...strStyles,
    unsafeCSS(
      `:host { display: block; height: 24rem; } :host([hidden]) { display: none; } ${mapCss}`
    ),
  ];

  /** The map's state, when the app shares it; else made from the properties below */
  @property({ attribute: false }) store?: MapStore;
  @property({ attribute: false }) sources: readonly MapSource[] = [];
  /** Which searches to ask; default the map's places, OpenStreetMap and, when on, Google */
  @property({ attribute: false }) search?: readonly SearchProvider[];
  @property({ attribute: false }) center?: GeoCoordinates;
  @property({ type: Number }) zoom?: number;
  /** A shared link's place and view (`linkFromParams`) */
  @property({ attribute: false }) link?: MapLink;
  @property() mode: 'browse' | 'pick' = 'browse';
  /** The chosen point (`mode="pick"`) */
  @property({ attribute: false }) point?: GeoCoordinates | null;
  /** Reviews in the card: "Add a review", and the posts about the place */
  @property({ type: Boolean }) reviews = false;
  /** Looks up the open place's wiki page and offers to add one */
  @property({ type: Boolean }) wiki = false;
  /**
   * The post type of a place's page (its manifest's id or address): the card shows the whole page,
   * with `@stufftr/plugin-venue/components` and `@stufftr/web/components` loaded
   */
  @property({ attribute: 'place-type' }) placeType?: string;
  @property({ attribute: false }) relays?: readonly string[];
  /** How places join (`ClusterOptions`), `false` never */
  @property({ attribute: false }) cluster?: MapOptions['cluster'];
  /** Draws a place's pin (`MapOptions`) */
  @property({ attribute: false }) pin?: MapOptions['pin'];
  @property({ type: Boolean, attribute: 'hide-search' }) hideSearch = false;
  @property({ type: Boolean, attribute: 'hide-locate' }) hideLocate = false;
  @property({ type: Boolean, attribute: 'hide-sources' }) hideSources = false;
  @property({ type: Boolean, attribute: 'hide-detail' }) hideDetail = false;
  /** The page scrolls past the map, which zooms by its buttons and pinching only */
  @property({ type: Boolean, attribute: 'no-wheel' }) noWheel = false;
  @property({ attribute: false }) messages?: Partial<MapMessages>;

  @state() _user?: GeoCoordinates;
  @state() _locating = false;
  @state() _problem = '';
  @query('.str-map-canvas') _canvas?: HTMLElement;
  _own?: MapStore;
  _mounted?: MountedMap;
  _stop?: () => void;
  _last?: MapState;

  get _m(): MapMessages {
    return { ...DEFAULT_MAP_MESSAGES, ...this.messages };
  }

  /** The state in use: `.store`, else the element's own */
  get state(): MapStore {
    if (this.store) return this.store;
    this._own ??= createMapStore({
      sources: this.sources,
      search: this.search,
      link: this.link,
      view: this._view,
      // Asked when a place opens, so `wiki` and `relays` may be set later
      findPage: async (item) =>
        this.wiki ? findPlacePage(item, this.relays && [...this.relays]) : undefined,
    });
    return this._own;
  }

  /** Loads what its sources have again, e.g. after a post was published */
  refresh(): void {
    this.state.reload();
  }

  get _view() {
    return this.center && { ...this.center, zoom: this.zoom ?? 13 };
  }

  override connectedCallback(): void {
    super.connectedCallback();
    void loadMapSettings();
    // Moved in the page: Lit doesn't draw again
    if (this.hasUpdated) this._mount();
  }

  override disconnectedCallback(): void {
    this._unmount();
    this._own?.destroy();
    this._own = undefined;
    super.disconnectedCallback();
  }

  _unmount(): void {
    this._stop?.();
    this._mounted?.destroy();
    this._mounted = undefined;
  }

  _mount(): void {
    if (!this._canvas || !this.isConnected) return;
    this._unmount();
    this._last = this.state.get();
    this._stop = this.state.subscribe(() => this._changed());
    this._mounted = mountMap(this._canvas, this.state, this._options);
    this.requestUpdate();
  }

  get _options(): MapOptions {
    return {
      mode: this.mode,
      point: this.point,
      onPoint: (point) => this.dispatchEvent(mapEvent('str-map-point', { point })),
      cluster: this.cluster,
      pin: this.pin,
      user: this._user,
      scrollWheelZoom: !this.noWheel,
      messages: this.messages,
      styled: true,
      onError: (error) => console.warn('str-map: background', error),
    };
  }

  _changed(): void {
    const last = this._last;
    const now = this.state.get();
    this.requestUpdate();
    if (this.mode === 'pick') {
      const picked = chooseSelected(this.state, (point, item) =>
        this.dispatchEvent(mapEvent('str-map-point', { point, item }))
      );
      if (picked) return;
    }
    // After choosing, which closes the place again: that isn't a change to tell
    this._last = now;
    if (last?.selected?.id !== now.selected?.id) {
      this.dispatchEvent(
        mapEvent('str-map-select', {
          item: now.selected ?? null,
          links: now.selected ? openPlaceIds(now.selected) : [],
        })
      );
    }
    if (now.bounds && last?.bounds !== now.bounds) {
      this.dispatchEvent(
        mapEvent('str-map-bounds', {
          bounds: now.bounds,
          view: now.view,
          geohashes: geohashesForBounds(now.bounds),
        })
      );
    }
  }

  override firstUpdated(): void {
    this._mount();
  }

  override willUpdate(changed: PropertyValues<this>): void {
    if (!this.hasUpdated) return;
    if (changed.has('sources') && !this.store) this.state.setSources(this.sources);
    if (changed.has('search') && this.search) this.state.setSearch(this.search);
    if (changed.has('link') && this.link) this.state.openLink(this.link);
    else if ((changed.has('center') || changed.has('zoom')) && this._view) {
      this.state.goTo(this._view);
    }
  }

  override updated(changed: PropertyValues<this>): void {
    if (changed.has('store') && this._mounted) this._mount();
    else this._mounted?.update(this._options);
  }

  async _locate(): Promise<void> {
    this._locating = true;
    this._problem = '';
    const found = await locateUser();
    this._locating = false;
    if (!found.success) {
      this._problem = this._m.locateFailed;
      return;
    }
    this._user = found.data;
    this.state.goTo({ ...found.data, zoom: Math.max(this.state.get().view.zoom, 14) });
    if (this.mode === 'pick') this.dispatchEvent(mapEvent('str-map-point', { point: found.data }));
  }

  /** What is loading or failed */
  _renderStatus(state: MapState) {
    const status = sourceStatus(this.state.sources(), state.sources, this._m);
    const lines = [...status.lines, ...(this._problem ? [this._problem] : [])];
    return html`<div class="str-map-bottom">
      <div class="str-map-status" role="status" ?hidden=${lines.length === 0}>
        ${lines.map((line) => html`<div>${line}</div>`)}
        ${
          status.failed
            ? html`<button class="str-button str-text str-small" part="button" @click=${() => this.state.reload()}>${this._m.retry}</button>`
            : nothing
        }
      </div>
    </div>`;
  }

  /** The sources to switch on and off: a button with a list, however many there are */
  _renderLayers(state: MapState) {
    const sources = this.state.sources();
    if (this.hideSources || sources.length < 2) return nothing;
    const m = this._m;
    return html`<details class="str-map-layers" ${ref(closeOnLeave)}>
      <summary class="str-icon-button str-map-control" part="button" aria-label=${m.sources} title=${m.sources}>${icon('layers')}</summary>
      <div class="str-map-layer-list" part="menu" role="group" aria-label=${m.sources}>
        ${sources.map((source) => {
          const { hidden = false, count = 0 } = state.sources[source.id] ?? {};
          return html`<label>
            <input type="checkbox" class="str-checkbox" .checked=${!hidden}
              @change=${() => this.state.showSource(source.id, hidden)} />
            <span class="icon" style=${styleMap({ color: source.color })}>${source.icon ?? '●'}</span>
            <span class="name">${source.label ?? source.id}</span>
            ${count > 0 ? html`<span class="muted">${count}</span>` : nothing}
          </label>`;
        })}
      </div>
    </details>`;
  }

  _renderDetail(item: MapItem, page: string | null | undefined) {
    return html`<div class="str-map-detail ${this.placeType ? 'whole' : ''}" part="card" @keydown=${(
      e: KeyboardEvent
    ) => {
      if (e.key === 'Escape') this.state.select(undefined);
    }}>
      <slot name="detail">
        <str-map-place
          closable
          exportparts="header, button, primary, link"
          .item=${item}
          .page=${this.wiki ? page : undefined}
          .relays=${this.relays}
          .placeType=${this.placeType}
          .messages=${this.messages}
          ?reviews=${this.reviews}
          @str-map-place-close=${() => this.state.select(undefined)}
        >
          <slot name="actions" slot="actions"></slot>
          ${this.querySelector('[slot="reviews"]') ? html`<slot name="reviews" slot="reviews"></slot>` : nothing}
        </str-map-place>
      </slot>
    </div>`;
  }

  override render() {
    const state = this.state.get();
    const m = this._m;
    return html`<div class="str-map" part="container">
      <div class="str-map-canvas" role="region" aria-label=${m.map}></div>
      <div class="str-map-top">
        ${
          this.hideSearch
            ? nothing
            : html`<str-map-search class="str-map-search" exportparts="input, button, primary, menu" .store=${this.state} .messages=${this.messages}></str-map-search>`
        }
        <slot name="controls"></slot>
        <div class="str-map-controls">
        ${this._renderLayers(state)}
        ${
          this.hideLocate
            ? nothing
            : html`<button class="str-icon-button str-map-control" part="button" aria-label=${m.locate} title=${m.locate}
                ?disabled=${this._locating} aria-busy=${this._locating ? 'true' : 'false'} @click=${this._locate}>${icon('locate')}</button>`
        }
        </div>
      </div>
      ${this._renderStatus(state)}
      ${state.selected && !this.hideDetail ? this._renderDetail(state.selected, state.page) : nothing}
    </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-map': StrMap;
  }
}
