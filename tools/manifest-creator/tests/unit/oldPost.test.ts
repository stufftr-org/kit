/**
 * An old post (#691, round 6): Jan's BTC Bar review, a kind 1 note naming its post type the old
 * way (`a` 30078:<pubkey>:nostr-post:venue-review-v1, label nostr-post). Registered, it is drawn as
 * a venue review; not registered (and not on relays), as its kind's note, with a note saying so.
 */
import '@stufftr/plugin-media/stub';
import '@stufftr/plugin-reference/stub';
import '@stufftr/plugin-stars/stub';
import '@stufftr/plugin-venue/stub';
import '@stufftr/plugin-wiki-entity/stub';
import { registerManifestAt } from '@stufftr/manifest/lookup';
import { valuesFromEvents } from '@stufftr/posts';
import { loadEventPostType } from '@stufftr/render/byAddress';
import { postView } from '@stufftr/render/postAt';
import type { SignedEvent } from '@stufftr/signer';
import { describe, expect, it, vi } from 'vitest';
import venueReview from '../../lib/manifests/venueReviewV1.json';
import event from './btcBarReview.fixture.json';

vi.mock('@stufftr/signer', async (original) => ({
  ...(await original<typeof import('@stufftr/signer')>()),
  // The relays answer nothing
  fetchEvents: async () => [],
}));

const review = event as SignedEvent;

describe('an old post (#691)', () => {
  it('registered, is drawn as a venue review', async () => {
    const stop = registerManifestAt('venue-review-v1', venueReview);
    try {
      const found = await loadEventPostType(review, []);
      expect(found.missing).toBeUndefined();
      expect(found.loaded.post?.id).toBe('venue-review-v1');
      const post = found.loaded.post ?? { id: '', fields: [] };
      // Editing reads every value (they're published again)
      const values = valuesFromEvents(post, [review]);
      expect(values.rating).toBe(5);
      expect(values.venue).toEqual([
        expect.objectContaining({
          osmId: '12630414272',
          countryCode: 'TH',
          wikiEntity: { pubkey: review.pubkey, dTag: 'btc-bar-pattaya-city-venue' },
        }),
      ]);
      // Both are `r` tags: the images are its photos, the worldtrip.guide link a link
      expect(values.photos).toEqual([
        'https://image.nostr.build/2f3694cddc15709897bbef1b4a57cda2e19214af920235f404ace57dfcc3c639.jpg',
        'https://image.nostr.build/443f14220f2cca9bfeeb9c4d188f991832c79b3c625f433d3638c16d2313b9c2.jpg',
      ]);
      expect(values.refs).toEqual([
        'https://www.worldtrip.guide/btc?lat=12.9346422&lng=100.8861028&zoom=20&venue=BTC+Bar',
      ]);
      // Its card: the photos and the link are written in its text, so they aren't drawn again
      const shown = postView([review], post)?.values ?? {};
      expect(shown.rating).toBe(5);
      expect(shown.photos).toBeUndefined();
      expect(shown.refs).toBeUndefined();
    } finally {
      stop();
    }
  });

  it('not registered, is drawn as its kind’s note, saying its post type wasn’t found', async () => {
    const found = await loadEventPostType(review, []);
    expect(found.missing).toBe(
      '30078:6a19c89b2694b307aae6dc40256264071a47bdad89d8ddae6d1ab7139a94015d:nostr-post:venue-review-v1'
    );
    expect(found.ref).toBe('kind1-standard-post');
    expect(found.loaded.spec).toBeDefined();
    const values = postView([review], found.loaded.post ?? { id: '', fields: [] })?.values ?? {};
    expect(String(values.content ?? Object.values(values)[0])).toContain('Small bar');
  });
});
