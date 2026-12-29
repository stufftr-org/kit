/**
 * @stufftr/place-review - How place reviews of other apps are shown (kind 30360 as Marco drafts it,
 * #473): the post type of the kind and the reader of its values. Read only: publishing the kind is
 * refused until its format is settled.
 */

import { ENVELOPE_SCHEMA_ID, type Envelope } from '@stufftr/manifest/envelope';
import { venueFromTags } from '@stufftr/plugin-venue';
import type { KindPublisher } from '@stufftr/plugins/kindPublishers';
import type { KindReader } from '@stufftr/plugins/kindReaders';
import { PLACE_REVIEW_KIND, type PlaceReview, readPlaceReview } from './placeReview';

const mapTo = (path: string) => [{ kind: PLACE_REVIEW_KIND, target: 'content', path }];

const score = (label: string, path: string) => ({
  type: 'StrStars',
  props: {
    label,
    type: 'number',
    schema: { minimum: 1, maximum: 10 },
    mapTo: mapTo(path),
    showNumber: true,
  },
  children: [],
});

const choice = (label: string, path: string, options: { value: string; label: string }[]) => ({
  type: 'StrSelect',
  props: { label, type: 'enum', mapTo: mapTo(path), options },
  children: [],
});

const count = (label: string, path: string) => ({
  type: 'StrNumber',
  props: { label, type: 'number', mapTo: mapTo(path) },
  children: [],
});

const elements = {
  quality: score('Quality', 'ratings.quality'),
  recommend: choice('Recommended', 'recommend', [
    { value: 'yes', label: 'Yes' },
    { value: 'no', label: 'No' },
  ]),
  text: {
    type: 'StrTextarea',
    props: { label: 'Review', type: 'string', mapTo: mapTo('review.text') },
    children: [],
  },
  value: score('Value', 'ratings.value'),
  experience: score('Experience', 'ratings.experience'),
  accessibility: score('Accessibility', 'ratings.accessibility'),
  aspects: {
    type: 'StrText',
    props: {
      label: 'More scores',
      description: "The author's own scores, from 1 to 10",
      type: 'string',
      mapTo: mapTo('ratings.aspects'),
    },
    children: [],
  },
  familiarity: choice('Knows the place', 'familiarity', [
    { value: 'low', label: 'First visit' },
    { value: 'medium', label: 'Occasional visits' },
    { value: 'high', label: 'Frequent visits' },
  ]),
  visited: {
    type: 'StrDate',
    props: { label: 'Visited', type: 'date', mapTo: mapTo('context.visited_at') },
    children: [],
  },
  duration: count('Minutes there', 'context.duration_minutes'),
  people: count('People', 'context.party_size'),
  place: {
    type: 'StrVenue',
    props: {
      label: 'Place',
      type: 'geo[]',
      schema: { maxItems: 1 },
      mapTo: [{ kind: PLACE_REVIEW_KIND, target: 'tag', tagName: 'g' }],
      providers: ['osm'],
    },
    children: [],
  },
};

export const PLACE_REVIEW_ENVELOPE: Envelope = {
  $schema: ENVELOPE_SCHEMA_ID,
  id: 'place-review-30360',
  version: '1.0.0',
  metadata: {
    name: 'Place review',
    description:
      "Another app's review of a place on OpenStreetMap (kind 30360, a draft): scores from 1 to 10, a text and details of the visit",
  },
  body: [
    {
      format: 'json-render@0.24',
      spec: {
        root: 'post',
        elements: {
          post: {
            type: 'StrPost',
            props: {
              publishFormats: [
                { id: 'place-review', label: 'Place review', kinds: [PLACE_REVIEW_KIND] },
              ],
              linkManifest: false,
            },
            children: Object.keys(elements),
          },
          ...elements,
        },
      },
    },
  ],
};

/** `{ wait_time: 5 }` as "wait time 5/10" */
const aspectsText = (aspects: PlaceReview['aspects']): string | undefined =>
  Object.entries(aspects)
    .map(([key, value]) => `${key.replace(/_/g, ' ')} ${value}/10`)
    .join(', ') || undefined;

function reviewValues(review: PlaceReview): Record<string, unknown> {
  const { quality, value, experience, accessibility, familiarity, text, recommend } = review;
  return {
    quality,
    value,
    experience,
    accessibility,
    familiarity,
    text,
    recommend: recommend === undefined ? undefined : recommend ? 'yes' : 'no',
    aspects: aspectsText(review.aspects),
    visited:
      review.visitedAt === undefined
        ? undefined
        : { start: new Date(review.visitedAt * 1000).toISOString().slice(0, 10) },
    duration: review.durationMinutes,
    people: review.partySize,
  };
}

/** The lengths of the `g` tags a review has at least, besides its longest of 9 */
const GEOHASH_LENGTHS = [4, 6];

/** The values of a place review; of one that can't be read only its place */
export const placeReviewReader: KindReader = {
  id: 'place-review',
  kinds: [PLACE_REVIEW_KIND],
  place: {
    geohashLengths: GEOHASH_LENGTHS,
    text: (event) => {
      const review = readPlaceReview(event.content);
      return review.success ? review.data.text : undefined;
    },
  },
  values: (event) => {
    const review = readPlaceReview(event.content);
    const place = venueFromTags(event.tags, {
      id: 'place',
      uiPlugin: 'venue',
      type: 'geo[]',
      mapTo: [],
    });
    const values = {
      ...(review.success ? reviewValues(review.data) : {}),
      place: place ? [place] : undefined,
    };
    return Object.fromEntries(Object.entries(values).filter(([, value]) => value !== undefined));
  },
};

/** Refuses to publish the kind: the values shown aren't its JSON, and its draft may still change */
export const placeReviewPublisher: KindPublisher = {
  id: 'place-review',
  kinds: [PLACE_REVIEW_KIND],
  check: () => ({ refused: 'Place reviews of this kind (30360) can be read, not published yet.' }),
};
