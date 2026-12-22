import type { UnsignedNostrEvent } from '@stufftr/core/nostr/event';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import { publishPost } from '@stufftr/posts';
import { describe, expect, it, vi } from 'vitest';
import './components';
import { manifestToWikiEvent } from './nip54';

const signed = vi.hoisted(() => [] as UnsignedNostrEvent[]);
vi.mock('@stufftr/signer', async (original) => ({
  ...(await original<typeof import('@stufftr/signer')>()),
  getPublicKey: async () => 'a'.repeat(64),
  getPublishRelays: async () => ['wss://relay.example'],
  signAndPublish: async (event: UnsignedNostrEvent) => {
    signed.push(event);
    return {
      signedEvent: { ...event, id: 'e'.repeat(64), sig: 's' },
      publishResults: { success: 1, results: [] },
    };
  },
}));

// The wiki's check before publishing asks relays whether the d is taken: free here (it waited
// for real relays' timeout, past the test's on a runner without them)
vi.mock('@stufftr/local/quorum', () => ({ queryRelays: async () => [] }));

const post = {
  id: 'beer-entity',
  version: '1',
  titleTemplate: { pattern: '{title} (Beer)', mode: 'raw' },
  dTagTemplate: { pattern: '{title}-(beer)', mode: 'raw' },
  fields: [
    { id: 'title', type: 'string', uiPlugin: 'text', mapTo: [{ kind: 30818, target: 'table' }] },
    { id: 'about', type: 'string', uiPlugin: 'text', mapTo: [{ kind: 30818, target: 'content' }] },
  ],
} as unknown as NostrPostManifest;

describe('publishing a wiki page with publishPost (Q20 on #698)', () => {
  it('publishes the page with its templates’ d and title and its Djot content', async () => {
    const values = { title: 'Bitcoin', about: 'A lager.' };
    const outcome = await publishPost({ post, values });
    expect('refused' in outcome ? outcome.refused : undefined).toBeUndefined();
    const [page] = signed;
    expect(page?.kind).toBe(30818);
    expect(page?.tags).toContainEqual(['d', 'bitcoin-beer']);
    expect(page?.tags).toContainEqual(['title', 'Bitcoin (Beer)']);
    const expected = manifestToWikiEvent(post, values, { dTag: 'bitcoin-beer' });
    expect(page?.content).toBe(expected.content);
  });
});
