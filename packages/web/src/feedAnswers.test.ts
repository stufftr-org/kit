// @vitest-environment happy-dom
import type { SignedEvent } from '@stufftr/signer';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/** Answers given by hand, by what was asked for */
const { manifests, interactions, answer } = vi.hoisted(() => {
  type Waiting = Map<string, (value: unknown) => void>;
  const waiting = (): Waiting => new Map();
  const answer = (from: Waiting) => (key: string) =>
    new Promise((resolve) => from.set(key, resolve));
  return { manifests: waiting(), interactions: waiting(), answer };
});

vi.mock('@stufftr/manifest/lookup', async (original) => ({
  ...(await original<object>()),
  fetchManifestByATag: answer(manifests),
}));
vi.mock('@stufftr/posts', async (original) => ({
  ...(await original<object>()),
  fetchFeedInteractions: (events: SignedEvent[]) => answer(interactions)(events[0]?.id ?? ''),
}));

import { NostrPostFeed } from './feed';

/** Lets the answers' promises and the element's updates run */
const settle = async (feed: NostrPostFeed) => {
  await new Promise((resolve) => setTimeout(resolve));
  await feed.updateComplete;
};

describe('<str-post-feed> and answers out of date (#786)', () => {
  let feed: NostrPostFeed;
  beforeEach(() => {
    feed = new NostrPostFeed();
    document.body.append(feed);
  });
  afterEach(() => feed.remove());

  it('takes a changed manifest-ref, and not the slower answer of the one before', async () => {
    const set = async (ref: string) => {
      feed.manifestRef = ref;
      await settle(feed);
    };
    await set('a');
    manifests.get('a')?.({ manifest: { id: 'a' } });
    await settle(feed);
    expect(feed._resolved?.id).toBe('a');
    await set('b');
    await set('c');
    manifests.get('c')?.({ manifest: { id: 'c' } });
    await settle(feed);
    manifests.get('b')?.({ manifest: { id: 'b' } });
    await settle(feed);
    expect(feed._resolved?.id).toBe('c');
    expect(feed.manifest).toBeUndefined();
  });

  it("keeps the shown events' comments when those of earlier ones come later", async () => {
    const inner = feed as unknown as {
      scheduleInteractionsAndProfiles(events: SignedEvent[]): void;
    };
    const event = (id: string) =>
      ({ id, pubkey: 'pk', kind: 1, tags: [] }) as unknown as SignedEvent;
    const comments = (id: string) => ({ interactionEvents: [event(id)], profileMap: {} });
    inner.scheduleInteractionsAndProfiles([event('old')]);
    inner.scheduleInteractionsAndProfiles([event('new')]);
    interactions.get('new')?.(comments('to-new'));
    await settle(feed);
    interactions.get('old')?.(comments('to-old'));
    await settle(feed);
    expect(feed.interactionEvents.map((e) => e.id)).toEqual(['to-new']);
  });
});
