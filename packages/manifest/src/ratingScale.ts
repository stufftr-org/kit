/**
 * @stufftr/manifest/ratingScale - A number written on a scale other apps share, and read back in the
 * field's own (#1004). Reviews of kind 34259 write both: `["rating", "0.800"]`, a fraction of the
 * full score, and `["s", "4"]`, whole stars out of 5.
 */

import type { PostField } from './types';
import { schemaNumber } from './valueSchema';

export type RatingScale = 'fraction' | 'stars';

const STARS = 5;

/** A field's full score: its schema's `maximum`, default 5 */
const fullScore = (field: PostField): number => schemaNumber(field, 'maximum') ?? STARS;

const isWholeStars = (stars: number): boolean =>
  Number.isInteger(stars) && stars >= 1 && stars <= STARS;

/**
 * Whether 0 is a score: of a category (`named`, #1045) and of a field whose range starts at 0. An
 * overall 0 is no score otherwise, as other apps write it
 */
const countsZero = (field: PostField, named: boolean): boolean =>
  named || schemaNumber(field, 'minimum') === 0;

/**
 * The value on the scale; undefined where it has none: no score, or half a star as whole ones.
 * `named`: the rating of a category
 */
export function toScale(
  value: unknown,
  field: PostField,
  scale: RatingScale,
  named = false
): string | undefined {
  if (typeof value !== 'number' || !(value > 0 || (value === 0 && countsZero(field, named))))
    return undefined;
  const fraction = Math.min(value / fullScore(field), 1);
  if (scale === 'fraction') return fraction.toFixed(3);
  // 3 of 5 may come out as 3.0000000000000004
  const stars = Number((fraction * STARS).toFixed(6));
  return isWholeStars(stars) ? String(stars) : undefined;
}

/**
 * A number on the scale in the field's own; undefined for what isn't on it. Some apps write stars
 * where the fraction goes: above 1 and up to 5 it is read as such. `named`: the rating of a category
 */
export function fromScale(
  raw: string,
  field: PostField,
  scale: RatingScale,
  named = false
): number | undefined {
  const given = raw.trim() === '' ? Number.NaN : Number(raw);
  if (scale === 'fraction' && given === 0) return countsZero(field, named) ? 0 : undefined;
  if (scale === 'stars' ? !isWholeStars(given) : !(given > 0 && given <= STARS)) return undefined;
  const isFraction = scale === 'fraction' && given <= 1;
  return Number(((isFraction ? given : given / STARS) * fullScore(field)).toFixed(2));
}
