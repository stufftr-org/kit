/**
 * What a post names without a wiki page, for every field type alike (ADR-0032): the reviewed beer and
 * a photo's venue (roles: `roleVenues.test.ts`; any field type: `things.test.ts` of `@stufftr/posts`)
 */
import '@stufftr/plugin-date/web';
import '@stufftr/plugin-media/web';
import '@stufftr/plugin-venue/web';
import '@stufftr/plugin-wiki-entity/web';
import '@stufftr/list/web';
import '@stufftr/plugin-hashtag/web';
import '@stufftr/plugin-markdown/web';
import '@stufftr/plugin-stars/web';
import '@stufftr/web/built-in-fields';
import '@stufftr/web/components';
import { CALENDAR_EVENT_MANIFEST } from '@stufftr/calendar';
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

describe('a band without a page, at a gig with a link of its own', () => {
  const performers = {
    id: 'performers',
    type: 'ref[]',
    uiPlugin: 'entity',
    metadata: { label: 'Performers' },
    mapTo: [
      { kind: 31923, target: 'tag', tagName: 'a' },
      { kind: 31923, target: 'content' },
    ],
  } as unknown as PostField;
  const gig = {
    ...CALENDAR_EVENT_MANIFEST,
    fields: [...CALENDAR_EVENT_MANIFEST.fields, performers],
  } as NostrPostManifest;
  const site = 'https://band.example/live_(2027)';
  const band = {
    dTag: '',
    resolvedPubkey: '',
    displayName: 'Not Proven',
    unlinked: true as const,
    externalIds: ['isni:0000'],
    links: ['https://notproven.bandcamp.com', site],
  };
  const values = {
    title: 'Punk night',
    when: { start: '2027-03-05T20:00', tzid: 'Europe/Prague' },
    performers: [band],
  };
  const tickets = 'https://tickets.example/1';

  it('has its links as `r` and its ids as `i`, and none of them is read as the gig’s link', () => {
    const event = publish(gig, { ...values, link: tickets }, 'timed');
    expect(tagsOf(event, 'r', 'i')).toEqual([
      ['r', tickets],
      ['i', 'isni:0000'],
      ...band.links.map((link) => ['r', link]),
    ]);
    const read = extractPrefillFromEvent(event, gig);
    expect(read.link).toBe(tickets);
    expect(read.performers).toEqual([band]);
    expect(tagsOf(publish(gig, read, 'timed'), 'r', 'i')).toEqual(tagsOf(event, 'r', 'i'));

    const without = extractPrefillFromEvent(publish(gig, values, 'timed'), gig);
    expect(without.link).toBeUndefined();
  });

  it('is removed with its links by an update, and added with them', () => {
    const plain = { ...band, links: ['https://notproven.bandcamp.com', 'https://band.example'] };
    const event = publish(gig, { ...values, performers: [plain], link: tickets }, 'timed');
    const changed = (now: unknown[], from = event) => {
      const before = extractPrefillFromEvent(from, gig);
      const content = formatPrefillAsUpdateComment(
        gig,
        31923,
        { ...before, performers: now },
        before
      );
      const comment = { ...event, id: '2'.repeat(64), kind: 1111, tags: [], content };
      return withUpdates(from, gig, [comment], [pubkey]);
    };
    const removed = changed([]);
    expect(tagsOf(removed, 'r', 'i')).toEqual([['r', tickets]]);
    const back = changed([plain], { ...event, ...removed });
    expect(new Set(tagsOf(back, 'r', 'i').map(String))).toEqual(
      new Set(tagsOf(event, 'r', 'i').map(String))
    );
  });
});
