/**
 * @stufftr/place-review - Place reviews as Marco drafts them (kind 30360, #473): a review of the place its
 * `i` tag names, its scores (1 to 10) and text as JSON in the content. Read only: the draft may
 * still change. https://gitea.kosmos.org/raucao/marco, doc/nostr/nip-place-reviews.md
 */

import { fail, type Result } from '@stufftr/core/helpers/result';

export const PLACE_REVIEW_KIND = 30360;

const FAMILIARITIES = ['low', 'medium', 'high'] as const;

/** How well the author knows the place: first visit, occasional, frequent */
export type PlaceFamiliarity = (typeof FAMILIARITIES)[number];

export interface PlaceReview {
  /** Scores from 1 to 10 */
  quality: number;
  value?: number;
  experience?: number;
  accessibility?: number;
  /** The author's own scores, e.g. `{ food: 9, wait_time: 5 }` */
  aspects: Record<string, number>;
  recommend?: boolean;
  familiarity?: PlaceFamiliarity;
  /** Unix time of the visit */
  visitedAt?: number;
  durationMinutes?: number;
  partySize?: number;
  text?: string;
  language?: string;
}

type Json = Record<string, unknown>;

const objectOf = (value: unknown): Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Json) : {};

const integerIn = (value: unknown, min: number, max: number): number | undefined =>
  Number.isInteger(value) && Number(value) >= min && Number(value) <= max
    ? Number(value)
    : undefined;

const scoreOf = (value: unknown): number | undefined => integerIn(value, 1, 10);

const textOf = (value: unknown): string | undefined =>
  (typeof value === 'string' && value.trim()) || undefined;

/** The latest time a `Date` can hold, in seconds */
const MAX_TIME = 8.64e12;
const ASPECT = /^[a-z][a-z0-9_]{1,31}$/;
const MAX_ASPECTS = 20;

const aspectsOf = (value: unknown): Record<string, number> =>
  Object.fromEntries(
    Object.entries(objectOf(value))
      .flatMap(([key, given]): [string, number][] => {
        const score = ASPECT.test(key) ? scoreOf(given) : undefined;
        return score === undefined ? [] : [[key, score]];
      })
      .slice(0, MAX_ASPECTS)
  );

/** A review from its content; it fails without its one required score. Other wrong parts are left out */
export function readPlaceReview(content: string): Result<PlaceReview> {
  try {
    const json = objectOf(JSON.parse(content));
    const ratings = objectOf(json.ratings);
    const context = objectOf(json.context);
    const review = objectOf(json.review);
    const quality = scoreOf(ratings.quality);
    if (json.version !== 1 || quality === undefined) return fail('Not a place review');
    return {
      success: true,
      data: {
        quality,
        value: scoreOf(ratings.value),
        experience: scoreOf(ratings.experience),
        accessibility: scoreOf(ratings.accessibility),
        aspects: aspectsOf(ratings.aspects),
        recommend: typeof json.recommend === 'boolean' ? json.recommend : undefined,
        familiarity: FAMILIARITIES.find((known) => known === json.familiarity),
        visitedAt: integerIn(context.visited_at, 0, MAX_TIME),
        durationMinutes: integerIn(context.duration_minutes, 0, 1440),
        partySize: integerIn(context.party_size, 1, 100),
        text: textOf(review.text),
        language: textOf(review.language),
      },
    };
  } catch (error) {
    return fail(error);
  }
}
