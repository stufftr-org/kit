/** The general review (`review-v1`, #1137) and the guide's review of an album, which extends it */
import '@stufftr/plugin-markdown/web';
import '@stufftr/plugin-media/web';
import '@stufftr/plugin-stars/web';
import '@stufftr/web/built-in-fields';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Envelope } from '@stufftr/manifest/envelope';
import { builtInPost } from '@stufftr/manifest/envelopeLoader';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import { buildPostEvents, extractPrefillFromEvent } from '@stufftr/posts';
import { describe, expect, it } from 'vitest';
import review from '../../lib/manifests/reviewV1.json';

const REVIEW = review as Envelope;

const guide = readFileSync(join(import.meta.dirname, '../../../../docs/guide/reviews.md'), 'utf8');
const inGuide = (id: string): Envelope => {
  const found = [...guide.matchAll(/```json\n(.*?)\n```/gs)]
    .map(([, json]) => JSON.parse(json ?? ''))
    .find((value) => value.id === id);
  if (!found) throw new Error(`${id} isn't in the guide`);
  return found;
};

const publish = (post: NostrPostManifest, values: Record<string, unknown>) => {
  const built = buildPostEvents(post, values, { pubkey: 'a'.repeat(64), selectedFormatId: '' });
  if (!('bundle' in built)) throw new Error(JSON.stringify(built.validationError));
  expect(built.bundle.events).toHaveLength(1);
  const [event] = built.bundle.events;
  if (!event) throw new Error('no event');
  return { ...event, id: '1'.repeat(64), sig: '' };
};
const tag = (event: { tags: string[][] }, name: string) =>
  event.tags.filter(([key]) => key === name).map((found) => found.slice(1));

const values = {
  title: 'Kind of Blue',
  rating: 4,
  review: 'Still **great**.',
  photos: ['https://example.com/cover.jpg'],
};

describe('the general review', () => {
  const post = builtInPost(REVIEW);
  const event = publish(post, values);

  it('is a review other apps read', () => {
    expect(event.kind).toBe(34259);
    expect(event.content).toContain('Still **great**.');
    expect(tag(event, 'title')).toEqual([['Kind of Blue']]);
    expect(tag(event, 's')).toEqual([['4']]);
    expect(tag(event, 'rating')).toEqual([['0.800']]);
    expect(tag(event, 'imeta')).toEqual([['url https://example.com/cover.jpg', 'm image/jpeg']]);
    expect(tag(event, 'alt')).toEqual([['Review: Kind of Blue, 4/5']]);
    expect(tag(event, 'm')).toEqual([]);
  });

  it('is one per title', () => {
    const again = publish(post, { ...values, rating: 2 });
    expect(tag(again, 'd')).toEqual(tag(event, 'd'));
    expect(tag(event, 'd')).not.toEqual([['']]);
  });

  it('is read back as it was written', () => {
    expect(extractPrefillFromEvent(event, post)).toMatchObject(values);
  });
});

describe('a review that extends it', () => {
  it('keeps its fields and adds its own', () => {
    const album = builtInPost(inGuide('album-review-v1'), [REVIEW]);
    expect(album.fields.map(({ id }) => id)).toEqual([
      'title',
      'rating',
      'review',
      'photos',
      'year',
    ]);
    const event = publish(album, { ...values, year: 1959 });
    expect(tag(event, 'm')).toEqual([['album']]);
    expect(tag(event, 'year')).toEqual([['1959']]);
    expect(tag(event, 'rating')).toEqual([['0.800']]);
    expect(tag(event, 'd')).not.toEqual(tag(publish(builtInPost(REVIEW), values), 'd'));
  });
});
