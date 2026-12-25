/**
 * Template parts of <str-venue-input> for a pasted Google Maps short link: the place's name when
 * the link came without its share text, and Google's matches to pick from (shown only for
 * picking; only the picked place's id is kept)
 */

import '@stufftr/ui/web/search-list';
import type { SearchListPick } from '@stufftr/ui/web/search-list';
import { html, nothing } from 'lit';
import type { GooglePlace } from '../googlePlaces';
import { VENUE_SEARCH_ID } from './inputParts';
import type { VenueInputMessages } from './venueMessages';

/** "Name of the place" and Find, for a short link without its share text */
export const renderShortLinkName = (m: VenueInputMessages, onFind: (name: string) => void) => {
  const find = (form: HTMLFormElement) => {
    const name = new FormData(form).get('name');
    if (typeof name === 'string' && name.trim()) onFind(name.trim());
  };
  return html`<form
    class="search-row short-name"
    @submit=${(e: SubmitEvent) => {
      e.preventDefault();
      find(e.target as HTMLFormElement);
    }}
  >
    <input
      class="search-input str-input"
      part="input"
      name="name"
      placeholder=${m.googleShortNamePlaceholder}
      aria-label=${m.googleShortNamePlaceholder}
    />
    <button class="str-button" part="button" type="submit">${m.googleShortFind}</button>
  </form>`;
};

/** Google's matches for a short link, to pick the place, under the venue search's field */
export const renderGooglePlaces = (
  places: GooglePlace[],
  m: VenueInputMessages,
  onPick: (place: GooglePlace) => void
) =>
  places.length
    ? html`<str-search-list
        class="results"
        for=${VENUE_SEARCH_ID}
        option-class="result-item"
        aria-label=${m.googleShortPick}
        open
        .items=${places.map((place) => ({
          id: place.id,
          label: place.name ?? place.id,
          content: html`${place.name ?? place.id}
            ${place.address ? html`<div class="result-type">${place.address}</div>` : nothing}`,
        }))}
        @str-search-list-pick=${(e: CustomEvent<SearchListPick>) => {
          const place = places[e.detail.index];
          if (place) onPick(place);
        }}
      ></str-search-list>`
    : nothing;
