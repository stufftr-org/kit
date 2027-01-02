/**
 * The creator's example manifests (envelopes, #698), by the key the example picker uses. Most are
 * this app's own (lib/manifests/*.json); the article comes from its package, and the plain post
 * extends the standard kind 1 post of `@stufftr/manifest`.
 * A manifest's own `metadata.description` (and its fields') says what it is for.
 */

import { ARTICLE_ENVELOPE } from '@stufftr/article';
import { CALENDAR_EVENT_ENVELOPE } from '@stufftr/calendar';
import type { Envelope } from '@stufftr/manifest/envelope';
import { registeredEnvelope } from '@stufftr/manifest/envelopeRegistry';
import { MEDIA_POST_ENVELOPE } from '@stufftr/plugin-media';
import absintheTasting from './manifests/absintheTastingV1.json';
import beerEntity from './manifests/beerEntityV1.json';
import beerReview from './manifests/beerReviewV1.json';
import beerStyle from './manifests/beerStyleBjcp2021.json';
import beerVenueEntity from './manifests/beerVenueEntityV1.json';
import blogPost from './manifests/blogPostV1.json';
import breweryEntity from './manifests/breweryEntityV1.json';
import cafeReview from './manifests/cafeReviewV1.json';
import calendarEventVenue from './manifests/calendarEventVenueV1.json';
import coffeeInCafe from './manifests/coffeeInCafe.json';
import geoReview from './manifests/geoReviewV1.json';
import simplePost from './manifests/kind1SimplePost.json';
import movieReview from './manifests/movieReviewV1.json';
import productReview from './manifests/productReviewV1.json';
import review from './manifests/reviewV1.json';
import savePlace from './manifests/savePlaceV1.json';
import venueEntity from './manifests/venueEntityV1.json';
import venueMedia from './manifests/venueMediaV1.json';
import venueReview from './manifests/venueReviewV1.json';

// JSON imports are typed by their values; they are envelopes (the examples test loads each)
const envelope = (raw: unknown): Envelope => raw as Envelope;

export const EXAMPLES: Record<string, Envelope> = {
  simple: envelope(simplePost),
  'geo-review': envelope(geoReview),
  // A NIP-52 calendar event with its location linked to the venue's wiki page (venue hub)
  'calendar-event': envelope(calendarEventVenue),
  article: ARTICLE_ENVELOPE,
  // The BJCP style list as a base manifest: the beer entity extends it by id, other apps by its
  // address once it's published
  'beer-style-bjcp-2021': envelope(beerStyle),
  // NIP-54 wiki entities (kind 30818) and posts linking them
  'wiki-brewery-entity': envelope(breweryEntity),
  'wiki-beer-entity': envelope(beerEntity),
  'wiki-beer-review': envelope(beerReview),
  // A tasting whose chapters have points of their own, read from its text (`StrChapterRatings`)
  'absinthe-tasting': envelope(absintheTasting),
  // The venue hub, filled from OpenStreetMap (a field's `sources.osm`)
  'wiki-venue-entity': envelope(venueEntity),
  'wiki-beer-venue-entity': envelope(beerVenueEntity),
  'save-place': envelope(savePlace),
  'venue-media': envelope(venueMedia),
  'venue-review': envelope(venueReview),
  'blog-post': envelope(blogPost),
  // A review of anything, for reviews of one sort of thing to extend (#1137)
  review: envelope(review),
  'cafe-review': envelope(cafeReview),
  'movie-review': envelope(movieReview),
  'product-review': envelope(productReview),
  // Inheritance: extends venue-review-v1, relabels its review and adds coffee fields
  'coffee-in-cafe': envelope(coffeeInCafe),
};

/** Packages' post types the examples extend, before their components have registered them */
const PACKAGE_PARENTS: Envelope[] = [CALENDAR_EVENT_ENVELOPE, MEDIA_POST_ENVELOPE];

/**
 * Every post type an example may extend: the examples and the packages' parents. The one list for
 * the editor (`exampleByRef`) and the preview (`exampleRegistrations`), so neither asks relays
 */
export const EXAMPLE_PARENTS: readonly Envelope[] = [
  ...Object.values(EXAMPLES),
  ...PACKAGE_PARENTS,
];

/**
 * A parent by reference: an example by its id or an address ending with it
 * (`30078:<pubkey>:stufftr:<id>`), else a post type registered by id (the standard kind 1 post,
 * a package's built-in ones; the calendar event, the photos and videos post)
 */
export const exampleByRef = (ref: string): Envelope | undefined =>
  EXAMPLE_PARENTS.find((example) => example.id === ref || ref.endsWith(`:${example.id}`)) ??
  registeredEnvelope(ref);

/** A new post type to start from: a post with one text field */
export const NEW_POST_TYPE: Envelope = {
  $schema: 'stufftr:manifest@0.1.0',
  id: 'my-post-type',
  version: '1.0.0',
  metadata: { name: 'My post type' },
  body: [
    {
      format: 'json-render@0.24',
      spec: {
        root: 'post',
        elements: {
          post: { type: 'StrPost', props: {}, children: ['text'] },
          text: {
            type: 'StrTextarea',
            props: {
              label: 'Text',
              type: 'string',
              required: true,
              mapTo: [{ kind: 1, target: 'content' }],
            },
            children: [],
          },
        },
      },
    },
  ],
};

/**
 * What the preview registers (`registerManifestAt`): each parent by its id, and by the address an
 * example's `extends` names it with, so no example's parent is asked from relays
 */
export function exampleRegistrations(): Array<[string, Envelope]> {
  const byId = EXAMPLE_PARENTS.map((parent): [string, Envelope] => [parent.id, parent]);
  const named = Object.values(EXAMPLES).flatMap((example): Array<[string, Envelope]> => {
    const ref = example.extends;
    const parent = typeof ref === 'string' && ref.includes(':') ? exampleByRef(ref) : undefined;
    return parent ? [[ref as string, parent]] : [];
  });
  return [...byId, ...named];
}
