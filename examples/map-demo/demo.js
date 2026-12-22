// The fields a place's page and its "Add" forms use
import '../../split/base.js';
import {
  linkFromParams,
  listSource,
  nostrSource,
  overpassSource,
  paramsForView,
  venueOf,
} from '../../split/map.js';
import { registerManifest } from '../../split/wiki.js';

const $ = (id) => document.getElementById(id);

// ── 1. Places from several sources ───────────────────────────────────

const map = $('places');
const params = new URLSearchParams(location.search);
const link = linkFromParams(params);
map.center = link.view ?? { lat: 50.0833, lon: 14.4233 };
map.zoom = link.view?.zoom ?? 13;
if (link.placeId || link.placeName) map.link = link;
// The post types of places' pages and of what they list, this example's own copies
// (`tools/manifest-creator/lib/manifests`); published ones work by their `30078:` address
const TYPES = ['venueEntityV1', 'venueReviewV1', 'venueMediaV1', 'calendarEventVenueV1'];
for (const name of TYPES) {
  registerManifest(await (await fetch(`./manifests/${name}.json`)).json());
}
map.placeType = 'venue-entity-v1';
map.sources = [
  // Reviews with a place, of any kind; `tags` narrows them to one post type
  nostrSource({ id: 'reviews', label: 'Reviews', icon: '★' }),
  // Its own server route instead: `proxyUrl: '/api/btc-places'`
  overpassSource({
    id: 'btc',
    label: 'Takes Bitcoin',
    icon: '₿',
    color: 'var(--str-color-tertiary)',
    filters: ['["payment:bitcoin"="yes"]', '["currency:XBT"="yes"]', '["payment:lightning"="yes"]'],
  }),
  listSource({
    id: 'ours',
    label: 'Our list',
    icon: '♥',
    color: 'var(--str-color-error)',
    url: './places.json',
  }),
];

const show = (event) => {
  const { item, page, view, geohashes } = event.detail;
  const text = { event: event.type, item: item && venueOf(item), page, view };
  $('event').textContent = JSON.stringify({ ...text, geohashes: geohashes?.length }, null, 2);
};
for (const name of ['select', 'bounds', 'review', 'wiki']) {
  map.addEventListener(`str-map-${name}`, show);
}

// The same state in a list beside the map
const drawList = () => {
  const { items, bounds, view, selected } = map.state.get();
  const inView = bounds
    ? items.filter(
        ({ lat, lon }) =>
          lat <= bounds.north && lat >= bounds.south && lon <= bounds.east && lon >= bounds.west
      )
    : [];
  $('count').textContent = inView.length;
  $('list').replaceChildren(
    ...inView.slice(0, 100).map((item) => {
      const button = document.createElement('button');
      button.className = 'str-button str-text';
      button.textContent = item.name;
      button.onclick = () => map.state.select(item);
      const row = document.createElement('li');
      row.append(button);
      return row;
    })
  );
  if (bounds) {
    history.replaceState(
      null,
      '',
      `?${paramsForView(view, selected, new URLSearchParams(location.search))}`
    );
  }
};
map.state.subscribe(drawList);

// ── 2. Choosing a point ──────────────────────────────────────────────

const picker = $('picker');
picker.addEventListener('str-map-point', (event) => {
  picker.point = event.detail.point;
  $('point').textContent = JSON.stringify(event.detail, null, 2);
});

// ── Theme ────────────────────────────────────────────────────────────

$('theme').onclick = () => {
  const dark = document.documentElement.classList.toggle('dark');
  $('theme').textContent = dark ? 'Light' : 'Dark';
};
