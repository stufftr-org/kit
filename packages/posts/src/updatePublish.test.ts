import type { DisplayableEvent } from '@stufftr/core/nostr/event';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchLinkedEvents } from './linkedEvents';
import { publishUpdateComment } from './updatePublish';
import {
  extractPrefillFromEvent,
  fieldsNotInUpdates,
  formatPrefillAsUpdateComment,
} from './updates';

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

  it('labels changes an AI wrote parts of (ADR-0029)', async () => {
    const input = { event, manifest, values: { name: 'New' }, original: {}, aiDraft: true };
    await publishUpdateComment(input);
    expect(signAndPublish.mock.calls[0]?.[0].tags).toContainEqual(['l', 'ai-draft', 'stufftr.ai']);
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

describe('what an update comment can say (#509)', () => {
  const at = (...targets: object[]) => targets.map((target) => ({ kind: 31923, ...target }));
  const tag = (tagName: string) => ({ target: 'tag', tagName });
  const gig = {
    id: 'gig',
    version: '1',
    fields: [
      { id: 'text', type: 'string', uiPlugin: 'textarea', mapTo: at({ target: 'content' }) },
      { id: 'source', type: 'string', uiPlugin: 'text', mapTo: at(tag('proxy'), tag('r')) },
      { id: 'genres', type: 'string[]', uiPlugin: 'hashtag', mapTo: at(tag('t')) },
      { id: 'place', type: 'geo[]', uiPlugin: 'venue', mapTo: at(tag('g')) },
      {
        id: 'bands',
        type: 'ref[]',
        uiPlugin: 'entity',
        mapTo: at(tag('a'), { target: 'content' }),
      },
    ],
  } as unknown as NostrPostManifest;

  it('says a field once, on one line; places and pages with links (ADR-0030)', () => {
    const values = {
      text: 'One.\n\nTwo.',
      source: 'https://x.example',
      genres: ['punk', 'noise'],
      place: [{ name: 'Fuga', geohash: 'u2s1' }],
      bands: [{ displayName: 'Slayer', unlinked: true, externalIds: ['https://s.example'] }],
    };
    expect(formatPrefillAsUpdateComment(gig, 31923, values, {}).split('\n')).toEqual([
      'update:text:One. Two.',
      'update:source:https://x.example',
      'update:genres:punk,noise',
      'update:bands:Slayer (https://s.example)',
    ]);
    expect(fieldsNotInUpdates(gig, 31923)).toEqual([]);
  });

  it("doesn't read a post's text as the pages it links", () => {
    const post = { ...event, kind: 31923, content: 'Two bands play' };
    expect(extractPrefillFromEvent(post, gig)).toEqual({ text: 'Two bands play' });
  });

  it("doesn't read a review's text as its venue, which then refused saving an edit (#831)", () => {
    const venue = (id: string) => ({
      id,
      type: 'geo[]',
      uiPlugin: 'venue',
      input: { linkOnly: true },
      mapTo: at(tag('a'), { target: 'content' }),
    });
    const fields = [...gig.fields, venue('tasting_at'), venue('purchase_at')];
    const review = { ...gig, fields } as NostrPostManifest;
    const post = { ...event, kind: 31923, content: 'Crisp and hoppy' };
    expect(extractPrefillFromEvent(post, review)).toEqual({ text: 'Crisp and hoppy' });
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
