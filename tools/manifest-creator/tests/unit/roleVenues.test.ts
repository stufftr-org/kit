/**
 * Venues in a role (`linkOnly`) without a wiki page: the beer review keeps the ids of where the
 * beer was tasted and bought as `i` tags, and the text says which is which (ADR-0032)
 */
import '@stufftr/list/web';
import '@stufftr/plugin-hashtag/web';
import '@stufftr/plugin-markdown/web';
import '@stufftr/plugin-media/web';
import '@stufftr/plugin-stars/web';
import '@stufftr/plugin-venue/web';
import '@stufftr/plugin-wiki-entity/web';
import '@stufftr/web/built-in-fields';
import '@stufftr/web/components';
import { decodeGeohash } from '@stufftr/core/helpers/geohash';
import { subjectIds, tagsWithoutLineIds } from '@stufftr/core/nostr/nip73';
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
const at = { geohash: 'u2fkbn', ...decodeGeohash('u2fkbn') };
const pub = {
  ...at,
  name: 'U Fleků, Křemencova, Praha',
  osmType: 'node',
  osmId: '1',
  googleCid: '9',
};
const shop = { ...at, name: 'Pivní galerie (Holešovice)', osmType: 'way', osmId: '2' };
const google = 'https://maps.google.com/?cid=9';
const osm = (id: string) => `https://www.openstreetmap.org/${id}`;

const example = EXAMPLE_PARENTS.find(({ id }) => id === 'beer-review-v1');
const { post } = example ? loadExample(example) : {};
if (!post) throw new Error('beer-review-v1 is missing');

const beer = {
  dTag: 'budvar-beer',
  resolvedPubkey: pubkey,
  externalIds: ['untappd:beer:5'],
  wikiEntity: undefined,
};

function publish(values: Record<string, unknown>, selectedFormatId = 'note') {
  const given = { beer: [beer], rating: 4, review: 'Crisp.', ...values };
  const built = buildPostEvents(post as never, given, { pubkey, selectedFormatId });
  if (!('bundle' in built)) throw new Error(JSON.stringify(built.validationError));
  const [event] = built.bundle.events;
  if (!event) throw new Error('no event');
  return { ...event, id: '1'.repeat(64), sig: '' };
}
const ids = (event: { tags: string[][] }) => event.tags.filter(([name]) => name === 'i');
/** Without its address, random per post */
const ownTags = (event: { tags: string[][] }) => event.tags.filter(([name]) => name !== 'd');
const read = (event: ReturnType<typeof publish>) => extractPrefillFromEvent(event, post);

describe('venues in a role without a page', () => {
  it('writes their ids, never where the post is, and a line in the text with their links', () => {
    const event = publish({ tasting_at: [pub], purchase_at: [shop] });
    expect(ids(event)).toEqual([
      ['i', 'untappd:beer:5'],
      ['i', 'osm:node:1', osm('node/1')],
      ['i', 'gcid:9', google],
      ['i', 'osm:way:2', osm('way/2')],
    ]);
    expect(event.tags.filter(([name]) => name === 'g' || name === 'location')).toEqual([]);
    expect(event.content).toBe(
      [
        'Crisp.',
        `Tasted at: ${pub.name} (${osm('node/1')}, ${google})`,
        `Purchased at: ${shop.name} (${osm('way/2')})`,
      ].join('\n')
    );
    expect(subjectIds(tagsWithoutLineIds(event))).toEqual(['untappd:beer:5']);
  });

  it.each(['note', 'review'])('reads each back in its role (%s)', (format) => {
    const event = publish({ tasting_at: [pub], purchase_at: [shop] }, format);
    const values = read(event);
    expect(values.tasting_at).toMatchObject([
      { name: pub.name, osmType: 'node', osmId: '1', googleCid: '9' },
    ]);
    expect(values.purchase_at).toMatchObject([{ name: shop.name, osmType: 'way', osmId: '2' }]);
    if (format === 'note') expect(values.review).toBe('Crisp.');
    expect(values.beer).toMatchObject([{ dTag: 'budvar-beer' }]);
    expect(JSON.stringify(values.beer)).not.toContain('osm:');
    // Edited without a change, the post is the same
    expect(ownTags(publish(values, format))).toEqual(ownTags(event));
    expect(publish(values, format).content).toBe(event.content);
  });

  it.each(['note', 'review'])('keeps a page and the ids of its venue together (%s)', (format) => {
    const wikiEntity = { pubkey, dTag: 'u-fleku-prague-venue' };
    const event = publish({ tasting_at: [{ ...pub, wikiEntity }], purchase_at: [shop] }, format);
    if (format === 'note')
      expect(event.content).toMatch(
        /\nTasted at: nostr:naddr1\w+ \(https:\/\/www\.openstreetmap\.org\/node\/1, https:/
      );
    const values = read(event);
    expect(values.tasting_at).toMatchObject([{ wikiEntity, osmId: '1', googleCid: '9' }]);
    expect(values.purchase_at).toMatchObject([{ osmId: '2' }]);
    expect(JSON.stringify(values.beer)).not.toContain('osm:');
    // The alt text names the venue, which only its page does now
    const published = (e: typeof event) => ownTags(e).filter(([name]) => name !== 'alt');
    expect(published(publish(values, format))).toEqual(published(event));
    expect(publish(values, format).content).toBe(event.content);
  });

  it('keeps a venue known only by an id, and a link with brackets in the name', () => {
    const { name: _, ...nameless } = pub;
    const google = { ...at, name: 'Pub (Praha)', googlePlaceId: 'ChIJ1' };
    const values = read(publish({ tasting_at: [nameless], purchase_at: [google] }));
    expect(values.tasting_at).toMatchObject([{ osmId: '1', googleCid: '9' }]);
    expect(values.tasting_at).not.toHaveProperty('0.name');
    expect(values.purchase_at).toMatchObject([{ name: 'Pub (Praha)', googlePlaceId: 'ChIJ1' }]);
  });

  it('names a venue without ids by its point', () => {
    const event = publish({ tasting_at: [{ ...at, name: 'Our garden' }] });
    expect(ids(event)[1]?.slice(0, 2)).toEqual(['i', 'geo:u2fkbn']);
    expect(read(event).tasting_at).toMatchObject([{ name: 'Our garden', geohash: 'u2fkbn' }]);
  });

  it('is changed by an update comment, the other role left as it is', () => {
    // Bought where it was tasted
    const event = publish({ tasting_at: [pub], purchase_at: [pub] });
    const values = read(event);
    const text = formatPrefillAsUpdateComment(
      post as never,
      1,
      { ...values, tasting_at: [shop] },
      values
    );
    expect(text).toMatch(/^update:tasting_at:Pivní galerie/);
    expect(formatPrefillAsUpdateComment(post as never, 1, values, values)).toBe('');
    const comment = { ...event, id: '2'.repeat(64), content: text, tags: [] };
    const changed = read(withUpdates(event, post as never, [comment]));
    expect(changed.tasting_at).toMatchObject([{ osmType: 'way', osmId: '2' }]);
    expect(changed.purchase_at).toMatchObject([{ osmId: '1', googleCid: '9' }]);

    // To a place with a page: its ids too
    const wikiEntity = { pubkey, dTag: 'galerie-venue' };
    const next = { ...values, tasting_at: [{ ...shop, wikiEntity }] };
    const paged = {
      ...comment,
      content: formatPrefillAsUpdateComment(post as never, 1, next, values),
    };
    expect(read(withUpdates(event, post as never, [paged])).tasting_at).toMatchObject([
      { wikiEntity, osmType: 'way', osmId: '2' },
    ]);
  });
});
