/**
 * @stufftr/plugin-geo - <str-geo-input>
 *
 * A point chosen on a map (<str-map mode="pick">, of @stufftr/map): pressed on the map, found by
 * its search, the user's position, or typed as latitude and longitude.
 *
 * Accepts .value (geohash string | null) and .field (PostField).
 * Dispatches 'str-value-changed' with { detail: { value: geohash_string, label? } }: `label` is the
 * name of a place picked from the search.
 */

import { type MapMessages, type MapView, PLACE_ZOOM } from '@stufftr/map';
import type { MapEventDetails, StrMap } from '@stufftr/map/web';
import '@stufftr/map/web';
import type { PostField } from '@stufftr/plugins/types';
import { StrElement, strStyles } from '@stufftr/ui/web';
import { html, nothing } from 'lit';
import { customElement, property, query, state } from 'lit/decorators.js';
import { decodeGeohash, encodeGeohash, type GeoCoordinates, type GeoPluginConfig } from '../core';
import { DEFAULT_GEO_MESSAGES, type GeoMessages } from './geoMessages';
import { geoInputStyles } from './inputStyles';

/** The zoom at which a chosen point is shown, at least */
const POINT_ZOOM = 13;
/** Looking at a place to set (`focusPoint`): its street */
const FOCUS_ZOOM = 18;
/** Without a value or focus */
const START = { lat: 48.8566, lon: 2.3522, zoom: 3 };

/** How close a value is shown: a country's or city's short geohash from further away */
function zoomOf(geohash: string, exact: boolean): number {
  if (geohash.length <= 2) return 5;
  if (geohash.length <= 4) return 11;
  return exact ? PLACE_ZOOM : POINT_ZOOM;
}

const samePoint = (a?: GeoCoordinates | null, b?: GeoCoordinates | null): boolean =>
  a === b || (!!a && !!b && a.lat === b.lat && a.lon === b.lon);

const round = (degrees: number): number => Math.round(degrees * 100000) / 100000;

@customElement('str-geo-input')
export class StrGeoInput extends StrElement {
  static override styles = [...strStyles, geoInputStyles];

  /** Geohash string (external value) */
  @property({ type: String })
  value: string | null = null;

  @property({ type: Object })
  field: PostField | null = null;

  /**
   * A geohash to look at while there's no value: the map zooms to it without a
   * marker, so the point is still the user's to set (e.g. a pasted link's place)
   */
  @property({ attribute: false })
  focusPoint: string | null = null;

  /**
   * The value's exact point where the one around knows it (a venue picked from a search): the
   * geohash alone is up to 600 m off. The pin is set there and the map shows its street
   */
  @property({
    attribute: false,
    hasChanged: (now: GeoCoordinates | null, before?: GeoCoordinates | null) =>
      !samePoint(now, before),
  })
  point: GeoCoordinates | null = null;

  /** When true, hides the built-in search bar (useful when wrapped by another component) */
  @property({ type: Boolean })
  hideSearch = false;

  @property({ attribute: false }) messages: Partial<GeoMessages> = {};

  private get m(): GeoMessages {
    return { ...DEFAULT_GEO_MESSAGES, ...this.messages };
  }

  /** The map's texts this field has its own for */
  get _mapMessages(): Partial<MapMessages> {
    const { searchPlaceholder, search, searching, locate, locateFailed } = this.m;
    return { searchPlaceholder, search, searching, locate, locateFailed };
  }

  /** The value's point, as precise as it was set */
  @state() private coords: GeoCoordinates | null = null;
  @query('str-map') _map?: StrMap;

  private get config(): GeoPluginConfig {
    return (this.field?.input as GeoPluginConfig) || {};
  }

  private get precision(): number {
    return this.config.precision ?? 6;
  }

  /** What the map shows before the user moves it */
  _start: MapView = START;

  override willUpdate(changed: Map<string, unknown>): void {
    if (!changed.has('value') && !changed.has('focusPoint') && !changed.has('point')) return;
    const had = this.coords;
    // Our own value: its point is known more precisely than the geohash says
    const own = had && encodeGeohash(had.lat, had.lon, this.precision) === this.value;
    const point = changed.has('point') && this.value ? this.point : null;
    if (point) this.coords = { lat: point.lat, lon: point.lon };
    else if (changed.has('value') && !own)
      this.coords = this.value ? decodeGeohash(this.value) : null;
    // Cleared from outside (a post started again, a draft deleted): no search left either
    if (changed.get('value') && !this.value) this._map?.state.clearSearch();
    const look = this._lookAt(had, !!point);
    if (!look) return;
    if (this._map) this._map.state.goTo(look);
    else this._start = look;
  }

  /**
   * Where to look for the new value: a point set from outside (an edited event's place, a venue
   * picked from a search) moves the map there, each time; the user's own press doesn't
   * (`setCoords`). Without a value, the point to look at. A place keeps a closer zoom
   */
  _lookAt(had: GeoCoordinates | null, exact: boolean): MapView | undefined {
    const { defaultZoom } = this.config;
    if (this.coords && this.value) {
      if (samePoint(had, this.coords)) return undefined;
      const zoom = zoomOf(this.value, exact);
      const now = this._map?.state.get().view.zoom ?? 0;
      return { ...this.coords, zoom: zoom >= POINT_ZOOM ? Math.max(zoom, now) : zoom };
    }
    if (this.focusPoint) return { ...decodeGeohash(this.focusPoint), zoom: FOCUS_ZOOM };
    return this._map ? undefined : { ...START, zoom: defaultZoom ?? START.zoom };
  }

  /** `label`: the place's name, when picked from the search */
  private setCoords(lat: number, lon: number, label?: string) {
    this.coords = { lat: round(lat), lon: round(lon) };
    // A place found by its name: its street
    const zoom = Math.max(this._map?.state.get().view.zoom ?? 0, label ? PLACE_ZOOM : POINT_ZOOM);
    this._map?.state.goTo({ ...this.coords, zoom });
    this.value = encodeGeohash(this.coords.lat, this.coords.lon, this.precision);
    this.dispatchEvent(
      new CustomEvent('str-value-changed', {
        detail: { value: this.value, ...(label ? { label } : {}) },
        bubbles: true,
        composed: true,
      })
    );
  }

  _onPoint(event: CustomEvent<MapEventDetails['str-map-point']>): void {
    event.stopPropagation();
    const { point, item } = event.detail;
    this.setCoords(point.lat, point.lon, item?.name);
  }

  override render() {
    const m = this.m;
    return html`
      <div class="container">
        <str-map
          class="map"
          mode="pick"
          exportparts="input, button, primary, menu"
          .center=${this._start}
          .zoom=${this._start.zoom}
          .point=${this.coords}
          .messages=${this._mapMessages}
          ?hide-search=${this.hideSearch}
          @str-map-point=${this._onPoint}
        ></str-map>

        <!-- Coordinate inputs -->
        <div class="coords-row">
          <div class="coord-field">
            <label class="str-label" part="label">${m.latitude}</label>
            <input
              class="coord-input str-input" part="input"
              type="number"
              step="0.00001"
              min="-90"
              max="90"
              placeholder="48.8566"
              .value=${this.coords?.lat != null ? String(this.coords.lat) : ''}
              @change=${(e: Event) => {
                const lat = Number.parseFloat((e.target as HTMLInputElement).value);
                if (!Number.isNaN(lat)) {
                  this.setCoords(lat, this.coords?.lon ?? 0);
                }
              }}
            />
          </div>
          <div class="coord-field">
            <label class="str-label" part="label">${m.longitude}</label>
            <input
              class="coord-input str-input" part="input"
              type="number"
              step="0.00001"
              min="-180"
              max="180"
              placeholder="2.3522"
              .value=${this.coords?.lon != null ? String(this.coords.lon) : ''}
              @change=${(e: Event) => {
                const lon = Number.parseFloat((e.target as HTMLInputElement).value);
                if (!Number.isNaN(lon)) {
                  this.setCoords(this.coords?.lat ?? 0, lon);
                }
              }}
            />
          </div>
        </div>

        ${this.value ? html`<div class="geohash-display">${m.geohash(this.value)}</div>` : nothing}

        <div class="str-hint" part="hint">${m.hint}</div>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-geo-input': StrGeoInput;
  }
}
