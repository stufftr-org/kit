import { loadEnvelope } from '@stufftr/manifest/envelopeLoader';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import type { SignedEvent } from '@stufftr/signer';
import { reviewManifest } from '@stufftr/test-fixtures/formatExamples';
import { describe, expect, it } from 'vitest';
import { newestVersion, postTypeFor, postTypeRefOf, postView } from './postAt';

const pk = 'a'.repeat(64);
const venue = `30818:${pk}:x-venue`;
const version = (created_at: number, rating: number): SignedEvent => ({
  id: String(created_at).padStart(64, '0'),
  pubkey: pk,
  sig: 's',
  kind: 30078,
  created_at,
  content: JSON.stringify({ rating, text: 'Good' }),
  tags: [
    ['d', 'review-1'],
    ['a', venue],
    ['l', 'venue-review', 'stufftr'],
    ['i', 'https://x.example'],
  ],
});
const post = loadEnvelope(JSON.parse(JSON.stringify(reviewManifest))).post as NostrPostManifest;

describe('a post shown by its address (#698)', () => {
  it('reads the newest version into its values, and the page as /host/event', () => {
    const older = version(1, 2);
    const newer = version(2, 4);
    const view = postView([older, newer], post);
    expect(view?.values).toMatchObject({ rating: 4, text: 'Good' });
    expect(view?.event).toEqual({
      address: `30078:${pk}:review-1`,
      id: newer.id,
      links: [`30078:${pk}:review-1`, 'https://x.example'],
    });
    expect(newestVersion([newer, older])).toBe(newer);
  });

  it('has no view without a version', () => {
    expect(postView([], post)).toBeUndefined();
  });

  it("finds the post type the event names: its manifest's a tag, else its label", () => {
    const address = `30078:${pk}:stufftr:venue-review`;
    expect(postTypeRefOf({ tags: [['a', address]] })).toBe(address);
    expect(postTypeRefOf(version(1, 3))).toBe('venue-review');
    expect(postTypeRefOf({ tags: [] })).toBeUndefined();
    // Naming none, an event is drawn with its kind's post type (Q14)
    expect(postTypeFor({ kind: 1, tags: [] })).toBe('kind1-standard-post');
    expect(postTypeFor({ kind: 9802, tags: [] })).toBe('kind-9802-generic');
    expect(postTypeFor({ kind: 1, tags: [['a', address]] })).toBe(address);
  });
});

describe('a card’s values (review 6471350205, #691 round 7)', () => {
  it('doesn’t draw a photo again that the text already shows', () => {
    const typed = {
      id: 'note-with-photos',
      version: '1',
      fields: [
        { id: 'text', type: 'string', label: 'Text', mapTo: [{ kind: 1, target: 'content' }] },
        {
          id: 'photos',
          type: 'string[]',
          label: 'Photos',
          mapTo: [{ kind: 1, target: 'tag', tagName: 'r' }],
        },
      ],
    } as unknown as NostrPostManifest;
    const photo = 'https://image.example/a.jpg';
    const other = 'https://image.example/b.jpg';
    const note: SignedEvent = {
      id: 'f'.repeat(64),
      pubkey: pk,
      sig: 's',
      kind: 1,
      created_at: 1,
      content: `Small bar ${photo}`,
      tags: [
        ['r', photo],
        ['r', other],
      ],
    };
    expect(postView([note], typed)?.values.photos).toEqual([other]);
  });
});
