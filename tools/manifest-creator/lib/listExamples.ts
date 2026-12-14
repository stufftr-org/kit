import { listField } from '@stufftr/list';
import type { ManifestList, NostrPostManifest } from '@stufftr/manifest/types';
import { withVenuePage } from './venuePageAction';

/**
 * Lists the examples' entity types offer (`lists`). A list's d-tag is
 * `stufftr:<listType>:<id>` (`stufftr:venue:visited`); Favourites has a fixed `dTag`,
 * so venues and beers go to one list.
 */
const FAVOURITES: ManifestList = {
  id: 'favourites',
  label: 'Favourites',
  dTag: 'stufftr:favourites',
};

export const VENUE_LISTS: ManifestList[] = [
  { id: 'want-to-go', label: 'Want to go' },
  { id: 'visited', label: 'Visited' },
  FAVOURITES,
];

export const BEER_LISTS: ManifestList[] = [
  { id: 'want-to-try', label: 'Want to try' },
  { id: 'liked', label: 'Liked' },
  FAVOURITES,
];

/** Save a place to lists without writing a review: a hooks-only publish format */
export const SAVE_PLACE_MANIFEST: NostrPostManifest = {
  id: 'save-place-v1',
  version: '1.0.0',
  // The list saves the venue's page: creating it is offered ticked
  actions: withVenuePage([], 'venue', { declared: true, default: true, required: false }),
  // No event of its own: the venue field creates or links the venue's page, the list field
  // saves it
  publishFormats: [{ id: 'save', label: 'Save only', kinds: [], default: true }],
  fields: [
    {
      id: 'venue',
      type: 'geo[]',
      uiPlugin: 'venue',
      input: {
        value: { schema: { maxItems: 1 } },
        precision: 6,
        providers: ['osm'],
        wikiEntity: 'venue-entity-v1',
      },
      mapTo: [{ kind: 1, target: 'tag', tagName: 'g' }],
      required: true,
      metadata: {
        label: 'Place',
        description: 'Search OpenStreetMap for the place; its wiki page is created or linked',
      },
    },
    listField({ saveField: 'venue', label: 'Save to lists', required: true }),
  ],
  metadata: {
    name: 'Save a place',
    description: 'Find a place and save it to your lists, e.g. Want to go; no post is published',
    tags: ['lists', 'venue'],
  },
};
