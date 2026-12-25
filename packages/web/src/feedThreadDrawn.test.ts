// @vitest-environment happy-dom

import type { Envelope } from '@stufftr/manifest/envelope';
import { loadEnvelope } from '@stufftr/manifest/envelopeLoader';
import { registerManifestAt } from '@stufftr/manifest/lookup';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import { reviewManifest } from '@stufftr/test-fixtures/formatExamples';
import { render } from 'lit';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { commentPostType, drawnEnvelope, renderFeedThread } from './feedThread';
import './render/postElement';
import type { StrPost } from './render/postElement';
import type { SignedEvent } from './signer';

vi.mock('./signer', async (original) => ({
  ...(await original<typeof import('./signer')>()),
  fetchProfile: async () => ({ name: 'Alena' }),
}));

const envelope = reviewManifest as unknown as Envelope;
const flat = loadEnvelope(envelope).post as NostrPostManifest;

const event = (
  id: string,
  kind: number,
  content: string,
  tags: SignedEvent['tags']
): SignedEvent => ({
  id: id.padStart(64, '0'),
  pubkey: 'b'.repeat(64),
  sig: 's',
  kind,
  created_at: 10,
  content,
  tags,
});
// A venue review naming its post type, and a plain note in the same feed
const review = event('1', 30078, JSON.stringify({ rating: 4, text: 'Good beer' }), [
  ['d', 'r1'],
  ['l', 'venue-review', 'stufftr'],
]);
const note = event('2', 1, 'just a note', []);

const stops: (() => void)[] = [];
afterEach(() => {
  for (const stop of stops.splice(0)) stop();
  document.body.replaceChildren();
});

/** The feed's cards for these posts, once each has loaded its page */
async function drawn(events: SignedEvent[], ctx: object) {
  const host = document.createElement('div');
  document.body.append(host);
  for (const root of events) {
    const item = document.createElement('div');
    host.append(item);
    render(
      renderFeedThread(
        { root, replies: [], reactions: [] } as never,
        {
          displayName: () => '',
          renderEventActions: () => document.createElement('span') as never,
          onCommentPublished: () => undefined,
          ...ctx,
        } as never
      ),
      item
    );
  }
  const cards = [...host.querySelectorAll<StrPost>('.event-item > str-post')];
  // Until each card's page has loaded: the first draw loads its parts, slower on a busy machine
  await vi.waitFor(() => expect(cards.every((card) => card._page !== undefined)).toBe(true), {
    timeout: 5000,
  });
  return cards;
}

describe('what a feed draws with its manifest (#691, 7974700305)', () => {
  it('a flat manifest isn’t drawn: each post loads by the type it names', async () => {
    stops.push(registerManifestAt('venue-review', envelope));
    const [reviewCard, noteCard] = await drawn([review, note], { manifest: flat });
    expect(reviewCard?.manifest).toBeUndefined();
    expect(reviewCard?._page).not.toBeNull();
    expect(noteCard?._page).not.toBeNull();
  });

  it('an envelope is drawn for the posts that name it; the others keep their own type', async () => {
    const changed = { ...envelope, metadata: { name: 'Venue review, being edited' } } as Envelope;
    const [reviewCard, noteCard] = await drawn([review, note], { envelope: changed });
    expect(reviewCard?.manifest).toBe(changed);
    expect(reviewCard?.postType).toMatch(/^str-post-manifest-/);
    expect(reviewCard?._page).not.toBeNull();
    expect(noteCard?.manifest).toBeUndefined();
    expect(noteCard?._page).not.toBeNull();
  });

  it('an explicit postType wins over the envelope', () => {
    expect(drawnEnvelope(review, { envelope, postType: 'other' })).toBeUndefined();
    expect(drawnEnvelope(review, { envelope })).toBe(envelope);
    expect(drawnEnvelope(note, { envelope })).toBeUndefined();
  });

  it('a comment manifest: an envelope is drawn as written, a flat one goes by its id', () => {
    expect(commentPostType(envelope)).toEqual({ manifest: envelope });
    expect(commentPostType(flat)).toEqual({ postType: 'venue-review' });
    expect(commentPostType(undefined)).toEqual({ postType: 'kind1-standard-post' });
  });
});
