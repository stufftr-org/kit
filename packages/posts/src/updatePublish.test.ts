import type { DisplayableEvent } from '@stufftr/core/nostr/event';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchLinkedEvents } from './linkedEvents';
import { publishUpdateComment } from './updatePublish';

const signAndPublish = vi.hoisted(() => vi.fn());
const fetchEvents = vi.hoisted(() => vi.fn());
vi.mock('@stufftr/signer', async (original) => ({
  ...(await original<typeof import('@stufftr/signer')>()),
  signAndPublish,
  fetchEvents,
}));
vi.mock('./relays', () => ({ getUserRelays: async () => ['wss://relay.example'] }));

const field = (id: string, kind: number) => ({
  id,
  type: 'string',
  uiPlugin: '',
  mapTo: [{ kind, target: 'tag', tagName: id }],
});
const manifest = {
  id: 'm',
  version: '1',
  fields: [field('name', 30078)],
} as unknown as NostrPostManifest;
const event: DisplayableEvent = {
  id: 'e1',
  kind: 30078,
  pubkey: 'author',
  created_at: 1,
  content: '',
  tags: [['d', 'x']],
};

beforeEach(() => {
  signAndPublish.mockReset().mockImplementation(async (e) => ({ signedEvent: { ...e, id: 'c' } }));
  fetchEvents.mockReset().mockResolvedValue([]);
});

describe('publishUpdateComment', () => {
  it('comments the changes on the post, by its address', async () => {
    const input = { event, manifest, values: { name: 'New' }, original: { name: 'Old' } };
    const result = await publishUpdateComment(input);
    expect(result.success && result.data?.id).toBe('c');
    const [comment, relays] = signAndPublish.mock.calls[0] ?? [];
    expect(comment.kind).toBe(1111);
    expect(comment.content).toContain('New');
    expect(comment.tags).toContainEqual(expect.arrayContaining(['A', '30078:author:x']));
    expect(relays).toEqual(['wss://relay.example']);
  });

  it('publishes nothing when nothing changed, and returns a failure', async () => {
    const same = { event, manifest, values: { name: 'Old' }, original: { name: 'Old' } };
    expect(await publishUpdateComment(same)).toEqual({ success: true, data: undefined });
    expect(signAndPublish).not.toHaveBeenCalled();
    signAndPublish.mockRejectedValue(new Error('refused'));
    const result = await publishUpdateComment({ ...same, values: { name: 'New' } });
    expect(!result.success && result.error.message).toBe('refused');
  });
});

describe('fetchLinkedEvents', () => {
  it("asks only for the manifest's other kinds, once", async () => {
    expect(await fetchLinkedEvents(event, manifest)).toEqual([]);
    expect(fetchEvents).not.toHaveBeenCalled();
    const two = {
      ...manifest,
      fields: [...manifest.fields, field('photo', 20)],
    } as NostrPostManifest;
    fetchEvents.mockResolvedValue([{ ...event, id: 'p', kind: 20 }]);
    expect(await fetchLinkedEvents(event, two)).toHaveLength(1);
    expect(await fetchLinkedEvents(event, two)).toHaveLength(1);
    expect(fetchEvents).toHaveBeenCalledTimes(1);
    expect(fetchEvents.mock.calls[0]?.[0]).toMatchObject({ kinds: [20], '#e': ['e1'] });
  });
});
