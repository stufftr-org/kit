/**
 * @stufftr/plugin-geo - <str-geo-view>
 *
 * Read-only location display with map links (OSM + Google Maps) and collapsible coordinates.
 * Accepts .value (geohash string), .field (PostField), and .messages (GeoViewMessages).
 */

import type { PostField } from '@stufftr/plugins/types';
import { icon, StrElement, strStyles } from '@stufftr/ui/web';
import { html } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { decodeGeohash } from '../core';
import { DEFAULT_GEO_VIEW_MESSAGES, type GeoViewMessages } from './geoMessages';
import { geoViewStyles } from './viewStyles';

@customElement('str-geo-view')
export class StrGeoView extends StrElement {
  static override styles = [...strStyles, geoViewStyles];

  @property({ type: String })
  value: string | null = null;

  @property({ type: Object })
  field: PostField | null = null;

  @property({ attribute: false })
  messages?: Partial<GeoViewMessages>;

  private get _m(): GeoViewMessages {
    return { ...DEFAULT_GEO_VIEW_MESSAGES, ...this.messages };
  }

  override render() {
    const m = this._m;
    if (!this.value || typeof this.value !== 'string') {
      return html`<span>${m.noLocation}</span>`;
    }

    const { lat, lon } = decodeGeohash(this.value);

    return html`
      <div class="geo-view">
        <span class="pin">${icon('location')}</span>
        <span class="links">
          <a
            class="str-chip map-link"
            part="chip"
            href="https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=15/${lat}/${lon}"
            target="_blank"
            rel="noopener noreferrer"
            >${m.openStreetMap} ${icon('openInNew')}</a
          >
          <a
            class="str-chip map-link"
            part="chip"
            href="https://www.google.com/maps/search/?api=1&query=${lat},${lon}"
            target="_blank"
            rel="noopener noreferrer"
            >${m.googleMaps} ${icon('openInNew')}</a
          >
        </span>
        <details class="geo-details">
          <summary>${m.coordinates}</summary>
          <span class="geo-meta">${this.value} · ${lat.toFixed(5)}, ${lon.toFixed(5)}</span>
        </details>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-geo-view': StrGeoView;
  }
}
