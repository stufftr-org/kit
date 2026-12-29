/** Template parts of <str-venue-input>: OpenStreetMap's search results and the picked venue's card */

import { webUrl } from '@stufftr/core/helpers/url';
import { osmUrl } from '@stufftr/map';
import { decodeGeohash } from '@stufftr/plugin-geo';
import '@stufftr/ui/web/disclosure';
import '@stufftr/ui/web/search-list';
import type { PostField } from '@stufftr/plugins/types';
import type { SearchListItem, SearchListPick } from '@stufftr/ui/web/search-list';
import { html, nothing } from 'lit';
import type { NominatimResult, VenueData } from '../core';
import type { GoogleMapsLink } from '../googleLink';
import { googleLinkFocus } from '../googleSearch';
import { resultLevel, type VenueLevel } from '../levels';
import type { VenueInputMessages } from './venueMessages';

/** The id of the venue search's text field, which the result lists belong to */
export const VENUE_SEARCH_ID = 'venue-search';

/** A Nominatim result as a search list option: its name, type and OSM id */
const osmOption = (
  r: NominatimResult,
  levels: VenueLevel[],
  m: Pick<VenueInputMessages, 'levelLabel'>
): SearchListItem => ({
  id: `${r.osm_type}:${r.osm_id}`,
  label: r.display_name,
  content: html`${r.display_name}
    <div class="result-type">
      ${levels.length > 1 ? `${m.levelLabel[resultLevel(r)]} · ` : ''}${r.class}/${r.type} ·
      ${r.osm_type}:${r.osm_id}
    </div>`,
});

/**
 * OpenStreetMap's matches, with their level when the field offers several, under the venue
 * search's field (↑/↓ choose one, then Enter picks it; until then Enter searches)
 */
export const renderOsmResults = (
  results: NominatimResult[],
  levels: VenueLevel[],
  m: Pick<VenueInputMessages, 'levelLabel'>,
  open: boolean,
  options: { onSelect: (result: NominatimResult) => void; onClose: () => void }
) =>
  html`<str-search-list
    class="results"
    for=${VENUE_SEARCH_ID}
    option-class="result-item"
    no-preselect
    ?open=${open}
    .items=${results.map((r) => osmOption(r, levels, m))}
    @str-search-list-pick=${(e: CustomEvent<SearchListPick>) => {
      const result = results[e.detail.index];
      if (result) options.onSelect(result);
    }}
    @str-search-list-close=${options.onClose}
  ></str-search-list>`;

/** The picked venue: its name, OSM link and Clear */
export const renderVenueCard = (v: VenueData, m: VenueInputMessages, onClear: () => void) => html`
  <div class="venue-card">
    ${v.name ? html`<div class="venue-name">📍 ${v.name}</div>` : nothing}
    <div class="venue-meta">
      ${
        v.osmType && v.osmId
          ? html`<a href="${osmUrl(v.osmType, v.osmId)}" target="_blank" rel="noopener">
              OSM ${v.osmType}:${v.osmId} ↗
            </a>`
          : nothing
      }
    </div>
    <button class="str-button str-text str-small str-danger" part="button" @click=${onClear}>
      ${m.clearVenue}
    </button>
  </div>
`;

/** The exact point of a venue picked from OSM; one set on the map or read from tags has only its geohash */
function pickedPoint(venue: VenueData | null): { lat: number; lon: number } | null {
  if (!venue?.osmId || !venue.geohash) return null;
  const { lat, lon } = venue;
  const cell = decodeGeohash(venue.geohash);
  return lat === cell.lat && lon === cell.lon ? null : { lat, lon };
}

/**
 * The map: the venue's point, or zoomed to a pasted Google link's point for the author to click. Folded,
 * it isn't there, so it loads no tiles
 */
export const renderVenueMap = (
  venue: VenueData | null,
  field: PostField | null,
  link: GoogleMapsLink | undefined,
  options: {
    label: string;
    open: boolean;
    onToggle: (open: boolean) => void;
    onPoint: (e: CustomEvent<{ value: string }>) => void;
  }
) => html`<str-disclosure
  label=${options.label}
  .open=${options.open}
  @str-toggle=${(e: CustomEvent<{ open: boolean }>) => {
    e.stopPropagation(); // not of a disclosure the field is in
    options.onToggle(e.detail.open);
  }}
>
  ${
    options.open
      ? html`<str-geo-input
          .value=${venue?.geohash ?? null}
          .point=${pickedPoint(venue)}
          .focusPoint=${googleLinkFocus(link)}
          .field=${field}
          .hideSearch=${true}
          @str-value-changed=${options.onPoint}
        ></str-geo-input>`
      : nothing
  }
</str-disclosure>`;

type Values = Record<string, unknown> | undefined;

/** What a venue is searched by when the post names it in another field; not a web address */
const placeNamed = (from: unknown, values?: Values): string | undefined => {
  const text = typeof from === 'string' ? values?.[from] : undefined;
  const name = typeof text === 'string' ? text.trim() : '';
  return name.length < 3 || webUrl(name) ? undefined : name;
};

/** While no venue is picked: a button to search for the one the post names in words (`searchFrom`) */
export function renderFindNamed(
  { value, field, formData }: { value: unknown; field: PostField | null; formData?: Values },
  m: Pick<VenueInputMessages, 'findNamed'>,
  onFind: (name: string) => void
) {
  const name = value ? undefined : placeNamed(field?.input?.searchFrom, formData);
  return name
    ? html`<div><button type="button" class="find-named str-button str-small str-tonal" part="button" @click=${() => onFind(name)}>${m.findNamed(name)}</button></div>`
    : nothing;
}

/** Under the search: that it runs, or found nothing */
export const renderSearchState = (
  isSearching: boolean,
  foundNone: boolean,
  m: Pick<VenueInputMessages, 'searching' | 'nothingFound'>
) =>
  isSearching || foundNone
    ? html`<div class="loading" role="status">${isSearching ? m.searching : m.nothingFound}</div>`
    : nothing;
