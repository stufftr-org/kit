/**
 * Reviews as kind 34259 (#1004): what the four review post types publish, that their values come back,
 * reviews other apps write in the same format, and the older ones of kind 30078
 */
import '@stufftr/list/web';
import '@stufftr/plugin-hashtag/web';
import '@stufftr/plugin-media/web';
import '@stufftr/plugin-reference/web';
import '@stufftr/plugin-stars/web';
import '@stufftr/plugin-venue/web';
import '@stufftr/plugin-wiki-entity/web';
import '@stufftr/web/built-in-fields';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import { chaptersOf, readChapters } from '@stufftr/plugin-stars';
import {
  buildPostEvents,
  extractPrefillFromEvent,
  formatPrefillAsUpdateComment,
  withUpdates,
} from '@stufftr/posts';
import { describe, expect, it } from 'vitest';
import { sourcePosts } from './manifestSources';
import oldReviews from './oldReviews.fixture.json';

const pubkey = 'a'.repeat(64);
const posts = sourcePosts();
const postOf = (id: string): NostrPostManifest => {
  const post = posts[id];
  if (!post) throw new Error(`${id} is missing`);
  return post;
};

const pub = {
  geohash: 'u2fkbn',
  lat: 50.08,
  lon: 14.42,
  name: 'U Sadu, Praha',
  osmType: 'node',
  osmId: '1',
};
const photo = 'https://example.com/beer.jpg';
const venueValues = { venue: [pub], rating: 4, review: 'Great tank beer.', photos: [photo] };

function publish(id: string, values: Record<string, unknown>, format = 'review') {
  const built = buildPostEvents(postOf(id), values, { pubkey, selectedFormatId: format });
  if (!('bundle' in built)) throw new Error(JSON.stringify(built.validationError));
  const events = built.bundle.events.map((event) => ({ ...event, id: '1'.repeat(64), sig: '' }));
  const review = events.find(({ kind }) => kind === 34259);
  if (!review) throw new Error('no review');
  return { events, review };
}
const tagsNamed = (event: { tags: string[][] }, name: string) =>
  event.tags.filter((tag) => tag[0] === name);
const written = (tags: string[][], content = 'Fine.') => ({
  id: '3'.repeat(64),
  pubkey: 'b'.repeat(64),
  kind: 34259,
  created_at: 1,
  content,
  tags,
  sig: '',
});

describe('a review of a place', () => {
  const { review } = publish('venue-review-v1', venueValues);

  it('has the tags the other review apps read', () => {
    expect(review.content).toContain('Great tank beer.');
    expect(tagsNamed(review, 'm')).toEqual([['m', 'place']]);
    expect(tagsNamed(review, 'd')).toEqual([['d', 'place:osm:node:1']]);
    expect(tagsNamed(review, 's')).toEqual([['s', '4']]);
    expect(tagsNamed(review, 'rating')).toEqual([['rating', '0.800']]);
    expect(review.tags).toContainEqual(expect.arrayContaining(['i', 'osm:node:1']));
    expect(tagsNamed(review, 'imeta')[0]?.[1]).toBe(`url ${photo}`);
  });

  it('is one per person and place, with a page or without', () => {
    const wikiEntity = { pubkey, dTag: 'u-sadu-praha-venue' };
    const again = publish('venue-review-v1', {
      ...venueValues,
      venue: [{ ...pub, wikiEntity }],
      rating: 2,
    });
    expect(tagsNamed(again.review, 'd')).toEqual(tagsNamed(review, 'd'));
    const { osmId: _, osmType: __, ...point } = pub;
    const nameless = publish('venue-review-v1', { ...venueValues, venue: [point] });
    expect(tagsNamed(nameless.review, 'd')).toEqual([['d', 'place:geo:u2fkbn']]);
  });

  it('is read back as it was written', () => {
    const values = extractPrefillFromEvent(review, postOf('venue-review-v1'));
    expect(values).toMatchObject({ rating: 4, venue: [{ osmId: '1' }], photos: [photo] });
  });

  it('beside a public note leaves the note as it was', () => {
    const { events } = publish('venue-review-v1', venueValues, 'hybrid-review');
    expect(events.map(({ kind }) => kind)).toEqual([1, 34259]);
    const [note] = events;
    expect(note && tagsNamed(note, 'rating')).toEqual([['rating', '4/5']]);
    expect(note && tagsNamed(note, 'm')).toEqual([]);
  });
});

describe('a review with categories', () => {
  const cafe = postOf('cafe-review-v1');
  const values = { ...venueValues, wifiRating: 2, coffeeQuality: 5, noiseLevel: 3 };
  const { review } = publish('cafe-review-v1', values);

  it('names each, the overall one first', () => {
    expect(tagsNamed(review, 'rating')).toEqual([
      ['rating', '0.800'],
      ['rating', '0.400', 'wifi'],
      ['rating', '1.000', 'coffee'],
      ['rating', '0.600', 'quietness'],
    ]);
  });

  it('keeps the overall one beside a category with the same score (#1120)', () => {
    const same = publish('cafe-review-v1', { ...venueValues, coffeeQuality: 4 }).review;
    expect(tagsNamed(same, 'rating')).toEqual([
      ['rating', '0.800'],
      ['rating', '0.800', 'coffee'],
    ]);
  });

  it('reads each by its name, in any order', () => {
    const read = extractPrefillFromEvent({ ...review, tags: [...review.tags].reverse() }, cafe);
    expect(read).toMatchObject({ rating: 4, wifiRating: 2, coffeeQuality: 5, noiseLevel: 3 });
    expect(read.foodQuality).toBeUndefined();
  });

  it('changes one by an update comment, and the overall one on both scales', () => {
    const before = extractPrefillFromEvent(review, cafe);
    const changed = { ...before, wifiRating: 5, rating: 3 };
    const content = formatPrefillAsUpdateComment(cafe, 34259, changed, before);
    const comment = { ...review, id: '2'.repeat(64), kind: 1111, content, tags: [] };
    const updated = withUpdates(review, cafe, [comment]);
    expect(extractPrefillFromEvent(updated, cafe)).toMatchObject({
      rating: 3,
      wifiRating: 5,
      coffeeQuality: 5,
      noiseLevel: 3,
    });
    expect(tagsNamed(updated, 's')).toEqual([['s', '3']]);
  });
});

describe('reviews of other apps', () => {
  const ratingOf = (...tags: string[][]) =>
    extractPrefillFromEvent(written([['m', 'place'], ...tags]), postOf('venue-review-v1')).rating;

  it('gives the rating in the form’s own scale', () => {
    expect(ratingOf(['rating', '0.800'], ['s', '4'])).toBe(4);
    expect(ratingOf(['rating', '0.9'])).toBe(4.5);
    // Some write stars there
    expect(ratingOf(['rating', '4'])).toBe(4);
    // `s` says what a number on another scale means
    expect(ratingOf(['rating', '80'], ['s', '4'])).toBe(4);
  });

  it('gives none for no stars, or for only a category', () => {
    expect(ratingOf(['rating', '0'])).toBeUndefined();
    expect(ratingOf(['rating', '80'])).toBeUndefined();
    expect(ratingOf(['rating', '0.2', 'service'])).toBeUndefined();
    expect(ratingOf(['rating', '0.2', 'service'], ['rating', '0.8'])).toBe(4);
  });
});

describe('older reviews (kind 30078)', () => {
  const read = (id: keyof typeof oldReviews) =>
    extractPrefillFromEvent({ ...written([]), ...oldReviews[id] }, postOf(id));

  it('are read as before', () => {
    const place = { rating: 4, review: 'review value', venue: [{ name: 'Garage' }] };
    expect(read('venue-review-v1')).toMatchObject(place);
    expect(read('coffee-in-cafe')).toMatchObject(place);
    expect(read('beer-review-v1')).toMatchObject({ rating: 4, review: 'review value' });
    expect(read('cafe-review-v1')).toMatchObject({ wifiRating: 4, vibeRating: 4, noiseLevel: 4 });
  });

  it('aren’t offered anymore', () => {
    for (const id of Object.keys(oldReviews)) {
      const kinds = (postOf(id).publishFormats ?? []).flatMap((format) => format.kinds);
      expect(kinds).toContain(34259);
      expect(kinds).not.toContain(30078);
    }
  });
});

describe('a review with points for its chapters (#1045)', () => {
  const tasting = postOf('absinthe-tasting-v1');
  const text =
    '## Barva\n10/10\nSytě olivově zelená.\n\n## Louche\n9/10\n\n## Aroma\n15/20\n\n## Tělo\n10/10\n\n## Chuť\n13/20\nHohohó!\n\n## Celkový dojem\n6/10';
  const absinthe = [{ dTag: 'talewanderer', resolvedPubkey: pubkey, externalIds: [] }];
  const { review } = publish('absinthe-tasting-v1', { absinthe, rating: 4, text });

  it('publishes the text as written, the main rating first, then the average and each chapter', () => {
    expect(review.content).toBe(text);
    expect(review.tags.filter(([name = '']) => !['a', 'alt'].includes(name))).toEqual([
      ['m', 'absinthe'],
      ['L', 'ISO-639-1'],
      ['l', 'cs', 'ISO-639-1'],
      ['d', `absinthe:30818:${pubkey}:talewanderer`],
      ['s', '4'],
      ['rating', '0.800'],
      ['rating', '0.817', 'average'],
      ['rating', '1.000', 'color'],
      ['rating', '0.900', 'louche'],
      ['rating', '0.750', 'aroma'],
      ['rating', '1.000', 'body'],
      ['rating', '0.650', 'taste'],
      ['rating', '0.600', 'overall'],
      ['L', 'stufftr'],
      ['l', 'absinthe-tasting-v1', 'stufftr'],
    ]);
  });

  it('is read back, and an edit of the text changes its points', () => {
    const read = extractPrefillFromEvent(review, tasting);
    const ratings = { color: 10, louche: 9, aroma: 15, body: 10, taste: 13, overall: 6 };
    expect(read).toMatchObject({ rating: 4, text, ratings });
    const edited = { ...read, text: text.replace('9/10', '/10') };
    const again = publish('absinthe-tasting-v1', edited).review;
    expect(tagsNamed(again, 'rating').map(([, , name]) => name)).toEqual([
      undefined,
      'average',
      'color',
      'aroma',
      'body',
      'taste',
      'overall',
    ]);
  });

  it('starts with the headings of its chapters, each with its place for points', () => {
    const field = (id: string) => tasting.fields.find((f) => f.id === id);
    const start = field('text')?.input?.value?.schema as { default: string };
    const { read, unknown } = readChapters(start.default, chaptersOf(field('ratings')));
    expect(read.map(({ problem }) => problem)).toEqual(Array(6).fill('noPoints'));
    expect(unknown).toEqual([]);
  });
});
