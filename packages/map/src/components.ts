/**
 * @stufftr/map/components - The map for dashboards (`str-map`), registered as a stub: its element
 * (`/web`) and Leaflet load when a dashboard places one.
 *
 * Its outputs let the page's lists follow it: `geohashes`, the area in view, as a feed's
 * `tags: { "g": … }`; `links`, the open place's ids, as its `links`.
 */

import { listLinkFilters, listTagFilters, strings } from '@stufftr/manifest/listFilters';
import { registerComponent, strictInput } from '@stufftr/plugins/components';
import { flag, listSourceInput, schemaObject, text, texts } from '@stufftr/plugins/contractSchemas';
import type { MapSource } from './mapSource';
import { nostrSource } from './nostrSource';
import { overpassSource } from './overpassSource';

const { postType, kinds, tags, manifests, links, relays } = listSourceInput;

/** `{ "#t": ["x"] }` as `{ t: ["x"] }` */
const byName = (filters: Record<string, string[]>): Record<string, string[]> =>
  Object.fromEntries(Object.entries(filters).map(([name, values]) => [name.slice(1), values]));

/** What the inputs name, as the map's sources: posts (one per kind of link), OpenStreetMap's places */
function sourcesOf(input: Readonly<Record<string, unknown>>): MapSource[] {
  const { posts, osm, osmLabel, postsLabel } = input;
  const source = { postType: input.postType, manifests: input.manifests, tags: input.tags };
  const linked = listLinkFilters({ links: input.links });
  const authors = strings(input.authors);
  const relayUrls = strings(input.relays);
  const named = [...Object.values(source), input.links, input.kinds, input.authors].some(
    (value) => value !== undefined
  );
  const label = typeof postsLabel === 'string' ? postsLabel : undefined;
  return [
    ...(posts === true || (named && posts !== false)
      ? (linked.length > 0 ? linked : [{}]).map((link, index) =>
          nostrSource({
            id: index === 0 ? 'posts' : `posts-${index + 1}`,
            label,
            ...(Array.isArray(input.kinds) ? { kinds: input.kinds } : {}),
            ...(authors.length > 0 ? { authors } : {}),
            ...(relayUrls.length > 0 ? { relays: relayUrls } : {}),
            tags: byName({ ...listTagFilters(source), ...link }),
          })
        )
      : []),
    ...(strings(osm).length > 0
      ? [
          overpassSource({
            filters: strings(osm),
            label: typeof osmLabel === 'string' ? osmLabel : 'OpenStreetMap',
            color: 'var(--str-color-tertiary)',
          }),
        ]
      : []),
  ];
}

// A page draws its elements again on every change of its state: the same inputs must be the same
// sources, or the map would ask them all again
const LAST_USED = 20;
const known = new Map<string, MapSource[]>();

const sameSources = (input: Readonly<Record<string, unknown>>): MapSource[] => {
  const key = JSON.stringify(input);
  const sources = known.get(key) ?? sourcesOf(input);
  known.delete(key);
  known.set(key, sources);
  const [oldest] = known.keys();
  if (known.size > LAST_USED && oldest !== undefined) known.delete(oldest);
  return sources;
};

const point = schemaObject({ lat: { type: 'number' }, lon: { type: 'number' } }, ['lat', 'lon']);

registerComponent({
  id: 'str-map',
  tagName: 'str-map',
  load: () => import('./web'),
  input: strictInput(
    {
      posts: {
        type: 'boolean',
        description: 'Posts with a place, in the area in view; on when the inputs below name some',
      },
      postsLabel: { type: 'string', description: "The posts' name where sources are switched" },
      postType,
      authors: { ...texts, description: 'Pubkeys' },
      kinds,
      tags,
      manifests,
      links,
      relays,
      osm: {
        ...texts,
        description:
          'OpenStreetMap places having any of these tags, as Overpass filters, e.g. ["[\\"amenity\\"=\\"cafe\\"]"]',
      },
      osmLabel: {
        ...text,
        description: "The OpenStreetMap places' name where sources are switched",
      },
      center: { ...point, description: 'Where it starts; default the world' },
      zoom: { type: 'number', minimum: 2, maximum: 19, description: 'The zoom it starts at' },
      reviews: { type: 'boolean', description: "An open place's card shows the posts about it" },
      wiki: { type: 'boolean', description: "An open place's card links its wiki page" },
      placeType: {
        ...text,
        description:
          "The post type of a place's page (its manifest's id or address): an open place's card shows the whole page",
      },
      hideSearch: { ...flag, description: 'true: no search for places' },
      hideSources: {
        ...flag,
        description: 'true: no switch of what it shows (posts, OpenStreetMap)',
      },
    },
    { description: 'A map of posts with a place and of OpenStreetMap places, in the area in view' }
  ),
  output: {
    type: 'object',
    properties: {
      geohashes: { ...texts, description: 'The area in view, e.g. for a list\'s tags {"g": …}' },
      links: {
        ...texts,
        description: "The open place's ids, for a list's links; empty without one",
      },
    },
  },
  events: { geohashes: 'str-map-bounds', links: 'str-map-select' },
  viewOnly: true,
  properties: ({ center, zoom, reviews, wiki, placeType, hideSearch, hideSources, ...input }) => ({
    ...Object.fromEntries(
      Object.entries({ center, zoom, reviews, wiki, placeType, hideSearch, hideSources }).filter(
        ([, value]) => value !== undefined
      )
    ),
    ...(strings(input.relays).length > 0 ? { relays: strings(input.relays) } : {}),
    sources: sameSources(input),
  }),
});

registerComponent({
  id: 'str-map-settings',
  tagName: 'str-map-settings',
  load: () => import('./web'),
  input: strictInput(
    {},
    {
      description:
        "The reader's own map servers and Google key, for every map; kept where they choose",
    }
  ),
  uses: ['services/map'],
  viewOnly: true,
});
