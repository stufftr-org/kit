/**
 * <str-venue-list>: a venue field with `input?.multiple` (e.g. a brewery's
 * taprooms). Lists the picked venues, each removable, and adds more through
 * the single-venue input's OSM search. Emits the list as `str-value-changed`.
 */

import type { PostField } from '@stufftr/plugins/types';
import { StrElement, strStyles } from '@stufftr/ui/web';
import { css, html } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { live } from 'lit/directives/live.js';
import type { VenueData } from '../core';
import { venueInputStyles } from './inputStyles';

/** A venue's identity, so the same place isn't listed twice */
const venueKey = (v: VenueData): string => {
  if (v.osmId) return `${v.osmType}:${v.osmId}`;
  if (v.googleCid) return `gcid:${v.googleCid}`;
  return v.wikiEntity?.dTag ?? v.geohash;
};

/** The place's own name, not OSM's full address */
const shortName = (v: VenueData): string =>
  v.name?.split(',')[0]?.trim() || v.wikiEntity?.dTag || v.geohash;

@customElement('str-venue-list')
export class StrVenueList extends StrElement {
  static override styles = [
    ...strStyles,
    venueInputStyles,
    css`
      /* One venue per row: its name, and × to remove it at the end */
      .venue-entry {
        flex-direction: row;
        align-items: center;
        justify-content: space-between;
        margin-bottom: 0.375rem;
      }
      .venue-entry .clear-btn {
        color: var(--str-color-error);
      }
    `,
  ];

  @property({ attribute: false }) value: VenueData[] = [];
  @property({ attribute: false }) field: PostField | null = null;

  private _emit(value: VenueData[]): void {
    this.value = value;
    this.dispatchEvent(
      new CustomEvent('str-value-changed', { detail: { value }, bubbles: true, composed: true })
    );
  }

  /** A place picked in the search, or a pasted Google place set on the map: add it */
  private _onPicked(e: CustomEvent): void {
    e.stopPropagation();
    const venue = e.detail.value as VenueData | null;
    // A place from the search (OSM) or a pasted Google link set on the map; plain map clicks aren't
    if (!venue?.osmId && !venue?.googleCid) return;
    const others = this.value.filter((v) => venueKey(v) !== venueKey(venue));
    this._emit([...others, venue]);
  }

  override render() {
    // The search input edits one venue at a time
    const single = this.field && {
      ...this.field,
      input: { ...this.field.input, multiple: false },
    };
    return html`
      ${this.value.map(
        (venue, index) => html`
          <div class="venue-card venue-entry">
            <span class="venue-name">📍 ${shortName(venue)}</span>
            <button
              type="button"
              class="clear-btn str-icon-button" part="button"
              aria-label="Remove"
              @click=${() => this._emit(this.value.filter((_, i) => i !== index))}
            >
              ×
            </button>
          </div>
        `
      )}
      <str-venue-input
        .value=${live(null)}
        .field=${single}
        .searchOnly=${true}
        @str-value-changed=${(e: CustomEvent) => this._onPicked(e)}
      ></str-venue-input>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-venue-list': StrVenueList;
  }
}
