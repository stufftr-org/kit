/**
 * @stufftr/plugin-geo - <str-geo-input>
 *
 * Interactive map-based location picker using Leaflet (OpenStreetMap).
 * Features:
 *   - Click on map to place/move marker
 *   - Search box with Nominatim geocoding
 *   - Geohash + lat/lon display that syncs with the map
 *   - "Use my location" button on the map (Geolocation API)
 *
 * Accepts .value (geohash string | null) and .field (PostField).
 * Dispatches 'str-value-changed' with { detail: { value: geohash_string, label? } }: `label` is the
 * name of a place picked from the search.
 */

import type { PostField } from '@stufftr/plugins/types';
import { StrElement, strStyles } from '@stufftr/ui/web';
import '@stufftr/ui/web/search-list';
import type { SearchListPick } from '@stufftr/ui/web/search-list';
import L from 'leaflet';
import { html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { decodeGeohash, encodeGeohash, type GeoCoordinates, type GeoPluginConfig } from '../core';
import { DEFAULT_GEO_MESSAGES, type GeoMessages } from './geoMessages';
import { geoInputStyles } from './inputStyles';

// Fix Leaflet default marker icons (broken by bundlers)
delete (L.Icon.Default.prototype as unknown as Record<string, unknown>)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
});

interface NominatimResult {
  lat: string;
  lon: string;
  display_name: string;
  /** The place's own name, when it has one */
  name?: string;
}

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

  /** When true, hides the built-in search bar (useful when wrapped by another component) */
  @property({ type: Boolean })
  hideSearch = false;

  @property({ attribute: false }) messages: Partial<GeoMessages> = {};

  @state() private locateError = '';

  private get m(): GeoMessages {
    return { ...DEFAULT_GEO_MESSAGES, ...this.messages };
  }

  /** Decoded coordinates for internal map display */
  @state() private coords: GeoCoordinates | null = null;

  @state() private searchQuery = '';
  @state() private searching = false;
  @state() private searchResults: NominatimResult[] = [];

  private map?: L.Map;
  private marker?: L.Marker;
  private _mapInitialized = false;

  private get config(): GeoPluginConfig {
    return (this.field?.input as GeoPluginConfig) || {};
  }

  private get precision(): number {
    return this.config.precision ?? 6;
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    if (this.map) {
      this.map.remove();
      this.map = undefined;
      this.marker = undefined;
      this._mapInitialized = false;
    }
  }

  protected updated(changed: Map<PropertyKey, unknown>) {
    super.updated(changed);
    // Initialize map after first render
    if (!this._mapInitialized) {
      this.initMap();
    }
    if (changed.has('focusPoint') && this.map && this.focusPoint && !this.value) {
      const { lat, lon } = decodeGeohash(this.focusPoint);
      this.map.setView([lat, lon], 18);
    }
    // If value changed externally, decode and update marker; the first one (e.g. an edited
    // event's place, set after the map was made) also moves the map there
    if (changed.has('value') && this.map && this.value) {
      this.coords = decodeGeohash(this.value);
      this.updateMarker(this.coords.lat, this.coords.lon, !this.marker);
    } else if (changed.has('value') && !this.value) {
      this._cleared();
    }
  }

  /** Cleared from outside (a post started again, a draft deleted): no pin, no search left */
  private _cleared(): void {
    this.coords = null;
    this.marker?.remove();
    this.marker = undefined;
    this._search++;
    this.searching = false;
    this.searchQuery = '';
    this.searchResults = [];
  }

  /** The search asked last: an older one's late answer is dropped (review 6471440531) */
  private _search = 0;

  private initMap() {
    const mapEl = this.shadowRoot?.querySelector('.map-inner') as HTMLElement | null;
    if (!mapEl) return;

    this._mapInitialized = true;

    // Decode geohash for initial position
    if (this.value) {
      this.coords = decodeGeohash(this.value);
    }
    // No value: the focus point (street level, no marker), else a world view
    const focus = !this.coords && this.focusPoint ? decodeGeohash(this.focusPoint) : null;
    const defaultLat = this.coords?.lat ?? focus?.lat ?? 48.8566;
    const defaultLon = this.coords?.lon ?? focus?.lon ?? 2.3522;
    const zoom = focus ? 18 : (this.config.defaultZoom ?? (this.coords ? 13 : 3));

    this.map = L.map(mapEl, {
      attributionControl: true,
      zoomControl: true,
    }).setView([defaultLat, defaultLon], zoom);

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OSM</a>',
      maxZoom: 19,
    }).addTo(this.map);

    // Place initial marker if value exists
    if (this.coords) {
      this.marker = L.marker([this.coords.lat, this.coords.lon]).addTo(this.map);
    }

    // Click to place marker
    this.map.on('click', (e: L.LeafletMouseEvent) => {
      this.setCoords(e.latlng.lat, e.latlng.lng);
    });

    // Leaflet needs a size recalc after being added to Shadow DOM
    requestAnimationFrame(() => {
      this.map?.invalidateSize();
    });
  }

  private updateMarker(lat: number, lon: number, pan = true) {
    if (!this.map) return;
    if (this.marker) {
      this.marker.setLatLng([lat, lon]);
    } else {
      this.marker = L.marker([lat, lon]).addTo(this.map);
    }
    if (pan) {
      this.map.setView([lat, lon], Math.max(this.map.getZoom(), 13));
    }
  }

  /** `label`: the place's name, when picked from the search */
  private setCoords(lat: number, lon: number, label?: string) {
    const roundedLat = Math.round(lat * 100000) / 100000;
    const roundedLon = Math.round(lon * 100000) / 100000;

    this.coords = { lat: roundedLat, lon: roundedLon };
    this.updateMarker(roundedLat, roundedLon);

    const geohash = encodeGeohash(roundedLat, roundedLon, this.precision);
    this.value = geohash;
    this.dispatchEvent(
      new CustomEvent('str-value-changed', {
        detail: { value: geohash, ...(label ? { label } : {}) },
        bubbles: true,
        composed: true,
      })
    );

    // Clear search results after selection
    this.searchResults = [];
  }

  private async handleSearch() {
    const query = this.searchQuery.trim();
    if (!query) return;

    const search = ++this._search;
    this.searching = true;
    this.searchResults = [];

    try {
      const resp = await fetch(
        `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(query)}&format=json&limit=5&addressdetails=0`,
        {
          headers: {
            'Accept-Language': 'en',
            'User-Agent': 'stufftr-plugin-geo/0.1',
          },
        }
      );

      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);

      const results: NominatimResult[] = await resp.json();
      if (search !== this._search) return;
      this.searchResults = results;

      // If exactly one result, auto-select it
      if (results.length === 1) {
        this.selectSearchResult(results[0]);
      }
    } catch (err) {
      console.error('Geocoding failed:', err);
    } finally {
      if (search === this._search) this.searching = false;
    }
  }

  private selectSearchResult(result: NominatimResult) {
    const name = result.name || result.display_name.split(',')[0]?.trim();
    this.setCoords(Number.parseFloat(result.lat), Number.parseFloat(result.lon), name);
    this.searchQuery = result.display_name;
    this.searchResults = [];
  }

  private handleLocateMe() {
    this.locateError = '';
    if (!navigator.geolocation) {
      this.locateError = this.m.locateFailed;
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        this.setCoords(pos.coords.latitude, pos.coords.longitude);
      },
      (err) => {
        this.locateError = `${this.m.locateFailed}: ${err.message}`;
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  render() {
    const m = this.m;
    return html`
      <link
        rel="stylesheet"
        href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"
      />
      <div class="container">
        <!-- Search -->
        ${
          this.hideSearch
            ? nothing
            : html`<div class="search-row">
                <input
                  class="search-input str-input" part="input"
                  id="geo-search"
                  type="text"
                  placeholder=${m.searchPlaceholder}
                  .value=${this.searchQuery}
                  @input=${(e: Event) => {
                    this.searchQuery = (e.target as HTMLInputElement).value;
                  }}
                  @keydown=${(e: KeyboardEvent) => {
                    // The results' list picks on Enter once ↑/↓ chose one
                    if (e.key === 'Enter' && !e.defaultPrevented && !e.isComposing) {
                      e.preventDefault();
                      this.handleSearch();
                    }
                  }}
                />
                <button
                  class="str-button str-filled" part="button primary"
                  type="button"
                  @click=${this.handleSearch}
                  ?disabled=${this.searching}
                >
                  ${this.searching ? m.searching : m.search}
                </button>
              </div>

              <!-- Search results: ↑/↓ choose, Enter picks, Escape closes -->
              ${
                this.searchResults.length > 0
                  ? html`<div class="search-results">
                      <str-search-list
                        class="results-list"
                        for="geo-search"
                        option-class="result-item"
                        no-preselect
                        open
                        .items=${this.searchResults.map((r) => ({
                          id: `${r.lat},${r.lon},${r.display_name}`,
                          label: r.display_name,
                        }))}
                        @str-search-list-pick=${(e: CustomEvent<SearchListPick>) => {
                          const result = this.searchResults[e.detail.index];
                          if (result) this.selectSearchResult(result);
                        }}
                        @str-search-list-close=${() => {
                          this.searchResults = [];
                        }}
                      ></str-search-list>
                    </div>`
                  : nothing
              }`
        }

        <!-- Map, with the locate button on it -->
        <div class="map-wrapper">
          <div class="map-inner"></div>
          <button
            class="locate str-button str-filled str-small"
            part="button"
            type="button"
            title=${m.locate}
            @click=${this.handleLocateMe}
          >
            📍 ${m.locate}
          </button>
        </div>
        ${this.locateError ? html`<div class="str-message str-error" role="alert">${this.locateError}</div>` : nothing}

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
