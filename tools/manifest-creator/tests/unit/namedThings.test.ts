/**
 * What a post names without a wiki page, for every field type alike (ADR-0032): the reviewed beer and
 * a photo's venue (roles: `roleVenues.test.ts`; any field type: `things.test.ts` of `@stufftr/posts`)
 */
import '@stufftr/plugin-media/web';
import '@stufftr/plugin-venue/web';
import '@stufftr/plugin-wiki-entity/web';
import '@stufftr/list/web';
import '@stufftr/plugin-hashtag/web';
import '@stufftr/plugin-markdown/web';
import '@stufftr/plugin-stars/web';
import '@stufftr/web/built-in-fields';
import '@stufftr/web/components';
import { decodeGeohash } from '@stufftr/core/helpers/geohash';
import type { NostrPostManifest, PostField } from '@stufftr/manifest/types';
import {
  buildPostEvents,
  extractPrefillFromEvent,
  formatPrefillAsUpdateComment,
  withUpdates,
} from '@stufftr/posts';
import { describe, expect, it } from 'vitest';
import { loadExample } from '../../lib/exampleLoad';
import { EXAMPLE_PARENTS } from '../../lib/examples';

const pubkey = 'a'.repeat(64);
const exampleOf = (id: string): NostrPostManifest => {
  const example = EXAMPLE_PARENTS.find((e) => e.id === id);
  const { post } = example ? loadExample(example) : {};
  if (!post) throw new Error(`${id} is missing`);
  return post;
};

function publish(post: NostrPostManifest, values: Record<string, unknown>, format?: string) {
  const built = buildPostEvents(post as never, values, { pubkey, selectedFormatId: format });
  if (!('bundle' in built)) throw new Error(JSON.stringify(built.validationError));
  const [event] = built.bundle.events;
  if (!event) throw new Error('no event');
  return { ...event, id: '1'.repeat(64), sig: '' };
}
const tagsOf = (event: { tags: string[][] }, ...names: string[]) =>
  event.tags.filter(([name = '']) => names.includes(name));
const ownTags = (event: { tags: string[][] }) => event.tags.filter(([name]) => name !== 'd');

const beerReview = exampleOf('beer-review-v1');
const budvar = (externalIds: string[]) => ({
  dTag: '',
  resolvedPubkey: '',
  displayName: 'Budvar 12° (Lager)',
  unlinked: true,
  externalIds,
});
const untappd = 'https://untappd.com/b/budvar/5';

describe('a beer without a page', () => {
  const reviewOf = (ids: string[], format: string) =>
    publish(beerReview, { beer: [budvar(ids)], rating: 4, review: 'Crisp.' }, format);

  it('is named in the text, with its ids', () => {
    const lineOf = (ids: string[]) => reviewOf(ids, 'note').content.split('\n').at(-1);
    expect(lineOf([])).toBe('Beer: Budvar 12° (Lager)');
    expect(lineOf(['untappd:beer:5'])).toBe('Beer: Budvar 12° (Lager) (untappd:beer:5)');
    expect(lineOf([untappd])).toBe(`Beer: Budvar 12° (Lager) (${untappd})`);
    expect(tagsOf(reviewOf([untappd], 'note'), 'a', 'i')).toEqual([['i', untappd]]);
  });

  it.each([
    ['note', []],
    ['note', ['untappd:beer:5', untappd]],
    ['app-data', []],
    ['app-data', ['untappd:beer:5', untappd]],
  ])('is read back by name and ids (%s, %j)', (format, ids) => {
    const event = reviewOf(ids, format);
    const values = extractPrefillFromEvent(event, beerReview);
    expect(values.beer).toMatchObject([
      { displayName: 'Budvar 12° (Lager)', unlinked: true, externalIds: ids },
    ]);
    expect(values.beer).toHaveLength(1);
    expect(values.review).toBe('Crisp.');
    const again = publish(beerReview, values, format);
    expect(ownTags(again)).toEqual(ownTags(event));
    expect(again.content).toBe(event.content);
  });

  it('leaves the text alone when the beer has its page', () => {
    const page = { dTag: 'budvar-beer', resolvedPubkey: pubkey, externalIds: ['untappd:beer:5'] };
    const event = publish(
      beerReview,
      { beer: [page], rating: 4, review: 'Good.\nBeer: cold' },
      'note'
    );
    expect(event.content).toBe('Good.\nBeer: cold');
    const values = extractPrefillFromEvent(event, beerReview);
    expect(values.review).toBe('Good.\nBeer: cold');
    expect(values.beer).toMatchObject([page]);
  });

  it('gets its page by an update comment', () => {
    const event = reviewOf([], 'note');
    const values = extractPrefillFromEvent(event, beerReview);
    const page = { dTag: 'budvar-beer', resolvedPubkey: pubkey, externalIds: [] };
    const text = formatPrefillAsUpdateComment(
      beerReview as never,
      1,
      { ...values, beer: [page] },
      values
    );
    const comment = { ...event, id: '2'.repeat(64), content: text, tags: [] };
    const changed = withUpdates(event, beerReview as never, [comment]);
    expect(extractPrefillFromEvent(changed, beerReview).beer).toMatchObject([
      { dTag: 'budvar-beer', resolvedPubkey: pubkey },
    ]);
    expect(changed.content).toBe('Crisp.');
  });
});

describe('a photo of a venue without a page', () => {
  const media = exampleOf('venue-media-v1');
  const at = { geohash: 'u2fkbn', ...decodeGeohash('u2fkbn') };
  const bar = { ...at, name: 'Fuga, Bratislava', osmType: 'node', osmId: '1' };
  const venueField = media.fields.find((f) => f.uiPlugin === 'venue') as PostField;

  it('names it, and shows one that has only its id', () => {
    const imageField = media.fields.find((f) => f.uiPlugin === 'media') as PostField;
    const image = ['https://files.example/a.jpg'];
    const event = publish(media, { [imageField.id]: image, [venueField.id]: [bar] }, 'picture');
    expect(event.content).toBe(
      `${venueField.metadata?.label ?? venueField.id}: Fuga, Bratislava (https://www.openstreetmap.org/node/1)`
    );
    const read = (e: typeof event) => extractPrefillFromEvent(e, media)[venueField.id];
    expect(read(event)).toMatchObject([{ name: 'Fuga, Bratislava', osmId: '1' }]);
    expect(read({ ...event, content: '' })).toMatchObject([{ osmType: 'node', osmId: '1' }]);
  });
});
