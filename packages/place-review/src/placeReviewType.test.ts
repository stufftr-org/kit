import { builtInPost } from '@stufftr/manifest/envelopeLoader';
import { kindPostType } from '@stufftr/manifest/kindPostTypes';
import { validateManifest } from '@stufftr/manifest/manifest';
import { publisherForKind } from '@stufftr/plugins/kindPublishers';
import { placeKinds, readerForKind } from '@stufftr/plugins/kindReaders';
import { describe, expect, it } from 'vitest';
import './components';
import { PLACE_REVIEW_ENVELOPE } from './placeReviewType';

const event = (content: unknown) => ({
  id: 'e',
  pubkey: 'a'.repeat(64),
  kind: 30360,
  created_at: 1,
  content: JSON.stringify(content),
  tags: [
    ['d', 'osm:node:1'],
    ['i', 'osm:node:1'],
    ['g', 'u2fkbt3xy'],
  ],
});
const valuesOf = (content: unknown) => readerForKind(30360)?.values?.(event(content), undefined);

describe('place reviews of other apps', () => {
  it('has a valid post type, the one of its kind', () => {
    expect(validateManifest(builtInPost(PLACE_REVIEW_ENVELOPE)).success).toBe(true);
    expect(kindPostType(30360).id).toBe(PLACE_REVIEW_ENVELOPE.id);
  });

  it('reads the values of its fields', () => {
    const values = valuesOf({
      version: 1,
      ratings: { quality: 9, aspects: { wait_time: 5, food: 9 } },
      recommend: false,
      context: { visited_at: 1714320000, party_size: 2 },
      review: { text: 'Good' },
    });
    expect(values).toMatchObject({
      quality: 9,
      aspects: 'wait time 5/10, food 9/10',
      recommend: 'no',
      visited: { start: '2024-04-28' },
      people: 2,
      text: 'Good',
      place: [{ osmType: 'node', osmId: '1', geohash: 'u2fkbt3xy' }],
    });
    const fields = Object.keys(PLACE_REVIEW_ENVELOPE.body[0]?.spec?.elements ?? {});
    expect(fields).toEqual(expect.arrayContaining(Object.keys(values ?? {})));
    expect(values).not.toHaveProperty('duration');
  });

  it('shows only the place of one it can’t read', () => {
    expect(Object.keys(valuesOf({ stars: 5 }) ?? {})).toEqual(['place']);
  });

  it('is a post about a place, read as its text, never the JSON', () => {
    expect(placeKinds()).toContain(30360);
    const text = readerForKind(30360)?.place?.text;
    const review = { version: 1, ratings: { quality: 9 }, review: { text: 'Cosy' } };
    expect(text?.(event(review))).toBe('Cosy');
    expect(text?.(event({ stars: 5 }))).toBeUndefined();
  });

  it('refuses to publish the kind', async () => {
    const publisher = await publisherForKind(30360);
    type Check = Parameters<NonNullable<NonNullable<typeof publisher>['check']>>;
    const answer = await publisher?.check?.(...([event({}), {}] as unknown as Check));
    expect(answer).toHaveProperty('refused');
  });
});
