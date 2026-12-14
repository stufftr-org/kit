/**
 * @stufftr/plugin-geo - <str-geo-view>
 *
 * Read-only location display with map links (OSM + Google Maps) and collapsible coordinates.
 * Accepts .value (geohash string) and .field (PostField).
 */

import type { PostField } from '@stufftr/plugins/types';
import { icon, StrElement, strStyles } from '@stufftr/ui/web';
import { css, html } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { decodeGeohash } from '../core';

@customElement('str-geo-view')
export class StrGeoView extends StrElement {
  static override styles = [
    ...strStyles,
    css`
      :host {
        display: block;
      }
      .geo-view {
        display: flex;
        align-items: center;
        gap: var(--str-space-2);
        padding: var(--str-space-1) 0;
        flex-wrap: wrap;
      }
      .pin {
        display: inline-flex;
        color: var(--str-color-on-surface-variant);
      }
      .links {
        display: inline-flex;
        align-items: center;
        gap: var(--str-space-2);
        flex-wrap: wrap;
      }
      .map-link {
        text-decoration: none;
      }
      .geo-details {
        font-size: var(--str-text-xs);
        color: var(--str-color-on-surface-variant);
      }
      .geo-details summary {
        cursor: pointer;
      }
      .geo-meta {
        display: inline-flex;
        gap: var(--str-space-2);
        margin-top: var(--str-space-1);
        font-family: var(--str-font-family-mono);
      }
    `,
  ];

  @property({ type: String })
  value: string | null = null;

  @property({ type: Object })
  field: PostField | null = null;

  override render() {
    if (!this.value || typeof this.value !== 'string') {
      return html`<span>No location</span>`;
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
            >OpenStreetMap ${icon('openInNew')}</a
          >
          <a
            class="str-chip map-link"
            part="chip"
            href="https://www.google.com/maps/search/?api=1&query=${lat},${lon}"
            target="_blank"
            rel="noopener noreferrer"
            >Google Maps ${icon('openInNew')}</a
          >
        </span>
        <details class="geo-details">
          <summary>Coordinates</summary>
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
