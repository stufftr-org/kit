import { coordinateEvents } from '@stufftr/manifest/coordinator';
import { loadEnvelope } from '@stufftr/manifest/envelopeLoader';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import type { SignedEvent } from '@stufftr/signer';
import { reviewManifest } from '@stufftr/test-fixtures/formatExamples';
import { describe, expect, it } from 'vitest';
import {
  aggregateFilter,
  aggregateFilters,
  aggregateOutcome,
  aggregateRows,
  maxEventsOf,
} from './aggregateSource';

const post = loadEnvelope(JSON.parse(JSON.stringify(reviewManifest))).post as NostrPostManifest;
const author = 'a'.repeat(64);
const postType = `30078:${author}:stufftr:venue-review`;

/** A review's events as published, with the label of its post type */
function review(rating: number, d: string, createdAt = 1): SignedEvent[] {
  const result = coordinateEvents(
    post,
    { venue: [`30818:${author}:garage`], rating, text: 'Why' },
    { pubkey: author, createdAt, dTag: d }
  );
  if (!result.success) throw new Error('not coordinated');
  return result.data.events.map((event, i) => ({
    ...event,
    tags: [...event.tags, ['l', 'venue-review', 'stufftr']],
    id: `${d}${i}${createdAt}`,
    sig: '',
  })) as SignedEvent[];
}

const aggregations = [
  { op: 'count' as const, as: 'reviews' },
  { op: 'mean' as const, field: 'rating', as: 'rating' },
];

describe('StrAggregate’s numbers (#696)', () => {
  it('asks relays for all posts of its source, up to maxEvents', () => {
    expect(
      aggregateFilter({ postType, kinds: [30078], tags: { t: 'x' }, maxEvents: 50 }, [author])
    ).toEqual({
      kinds: [30078],
      authors: [author],
      '#t': ['x'],
      '#l': ['venue-review'],
      limit: 50,
    });
    expect(maxEventsOf({})).toBe(500);
    expect(maxEventsOf({ maxEvents: 99999 })).toBe(5000);
    expect(aggregateFilter({}, undefined)).toEqual({ limit: 500 });
  });

  it('asks once per kind of link: posts linking any of them (#698)', () => {
    const page = `30818:${author}:the-garage`;
    expect(aggregateFilters({ links: [page, 'osm:node/42'] }, undefined)).toEqual([
      { limit: 500, '#a': [page] },
      { limit: 500, '#i': ['osm:node/42'] },
    ]);
  });

  it('reads values with the post type’s mapTo, the newest version of each post', () => {
    const events = [...review(4, 'one', 1), ...review(2, 'one', 2), ...review(5, 'two')];
    const rows = aggregateRows(events, { postType }, post);
    expect(rows.map((row) => row.values.rating).sort()).toEqual([2, 5]);
    expect(aggregateOutcome(aggregations, rows, post, false)).toEqual({
      result: { reviews: 2, rating: 3.5 },
      count: 2,
      capped: false,
    });
  });

  it('leaves out posts that aren’t its source’s', () => {
    const other = review(1, 'three').map((event) => ({
      ...event,
      tags: event.tags.filter((t) => t[0] !== 'l'),
    }));
    expect(aggregateRows([...review(5, 'two'), ...other], { postType }, post)).toHaveLength(1);
  });
});
