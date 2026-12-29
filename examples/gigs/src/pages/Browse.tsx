/**
 * Browsing gigs: an agenda, a week or a month of them by city and genre. The filter is in the page's
 * link, so it can be shared, as text or an image. More filters (who's going, people, calendars) are
 * the agenda's own bar; the link doesn't have them.
 */

import { encodeGeohash } from '@stufftr/core/helpers/geohash';
import type { PostField } from '@stufftr/manifest/types';
import type { VenueData } from '@stufftr/plugin-venue';
import '@stufftr/plugin-venue/web';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BAR_MESSAGES,
  cityName,
  type Filter,
  placeOf,
  readFilter,
  recentCities,
  rememberCity,
  VIEWS,
  type ViewId,
  writeFilter,
} from '../lib/filter';
import { GENRES } from '../lib/gigConstants';
import { GIG_MANIFEST } from '../lib/manifests';
import { eventLink } from '../lib/routes';
import { shareImage, shareText } from '../lib/share';

interface City {
  name: string;
  /** Its geohash */
  g: string;
}
const ANYWHERE: City = { name: '', g: '' };

/** The venue field's search, for cities only */
const CITY_FIELD: PostField = {
  id: 'city',
  type: 'geo',
  uiPlugin: 'venue',
  mapTo: [],
  input: { levels: ['city'] },
};

/** The city whose gigs show: the picked one, those picked before, or the venue field's search */
function CityPicker({ city, onPick }: { city: City; onPick: (city: City) => void }) {
  if (city.g) {
    return (
      <button
        type="button"
        className="str-chip"
        aria-label={`${city.name}: show gigs anywhere`}
        onClick={() => onPick(ANYWHERE)}
      >
        {city.name} ✕
      </button>
    );
  }
  return (
    <div className="city-search">
      <str-venue-input
        field={CITY_FIELD}
        searchOnly
        onstr-value-changed={(e) => {
          const venue = e.detail.value as VenueData | null;
          if (venue) onPick({ name: cityName(venue), g: encodeGeohash(venue.lat, venue.lon) });
        }}
      />
      {recentCities().map(([name, g]) => (
        <button key={g} type="button" className="str-chip" onClick={() => onPick({ name, g })}>
          {name}
        </button>
      ))}
    </div>
  );
}

/** What the bar needn't offer */
const PICKED_ABOVE = ['area', 'topic'];

export function Browse({ query }: { query: string }) {
  // The link's filter when the page opens; afterwards the page writes it
  const [initial] = useState(() => readFilter(query));
  const [city, setCity] = useState<City>(
    initial.g ? { name: initial.city, g: initial.g } : ANYWHERE
  );
  const [genreInput, setGenreInput] = useState(initial.genre);
  const [genre, setGenre] = useState(initial.genre.trim().toLowerCase());
  const [view, setView] = useState<ViewId>(initial.view);
  const [status, setStatus] = useState('');
  const agenda = useRef<HTMLElementTagNameMap['str-calendar-agenda']>(null);

  // A new one only when the filter changes: the agenda reloads on it
  const within = useMemo(
    () => ({ place: placeOf(city), ...(genre ? { '#t': [genre] } : {}) }),
    [city, genre]
  );
  const current = (): Filter => ({
    city: city.name,
    g: city.g,
    genre,
    view,
    from: agenda.current?.from,
  });
  // biome-ignore lint/correctness/useExhaustiveDependencies: written when the filter changes
  useEffect(() => {
    if (city.g) rememberCity(city.name, city.g);
    writeFilter(current());
  }, [city.name, city.g, genre, view]);

  const commitGenre = (value: string) => setGenre(value.trim().toLowerCase());
  const shareOptions = () => ({
    ...current(),
    query: { ...agenda.current?.shownScope, within },
    days: agenda.current?.days,
    view: agenda.current?.view ?? 'list',
  });
  const selected = VIEWS[view];

  return (
    <>
      <form className="filters" onSubmit={(e) => e.preventDefault()}>
        <fieldset className="city">
          <legend>City</legend>
          <CityPicker city={city} onPick={setCity} />
        </fieldset>
        <label>
          Genre
          <input
            className="str-input"
            list="genres"
            value={genreInput}
            placeholder="any"
            onChange={(e) => {
              setGenreInput(e.target.value);
              // Picked from the list: no need to leave the field
              if (GENRES.includes(e.target.value)) commitGenre(e.target.value);
            }}
            onBlur={(e) => commitGenre(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && commitGenre(e.currentTarget.value)}
          />
        </label>
        <label>
          View
          <select
            className="str-input"
            value={view}
            onChange={(e) => setView(e.target.value as ViewId)}
          >
            {Object.entries(VIEWS).map(([id, v]) => (
              <option key={id} value={id}>
                {v.label}
              </option>
            ))}
          </select>
        </label>
        <span className="share-buttons">
          <button
            type="button"
            className="str-button"
            onClick={() => shareText(shareOptions(), setStatus)}
          >
            Share
          </button>
          <button
            type="button"
            className="str-button"
            onClick={() => shareImage(shareOptions(), setStatus)}
          >
            Image
          </button>
        </span>
      </form>
      <p className="str-hint" role="status">
        {status}
      </p>
      <datalist id="genres">
        {GENRES.map((g) => (
          <option key={g} value={g} />
        ))}
      </datalist>
      <str-calendar-agenda
        ref={agenda}
        manifest={GIG_MANIFEST}
        // A city's gigs at the city's times, wherever the viewer is
        eventZones
        // Rows link to the gig's page; "Details" opens it in place
        eventHref={eventLink}
        from={initial.from}
        // The city and genre picked above hold for whatever the reader adds in the bar
        within={within}
        filterBar
        lockFilters={PICKED_ABOVE}
        filterMessages={BAR_MESSAGES}
        editable
        view={selected.view}
        days={'days' in selected ? selected.days : undefined}
        onstr-calendar-agenda-change={() => writeFilter(current())}
      />
    </>
  );
}
