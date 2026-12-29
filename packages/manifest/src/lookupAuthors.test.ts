import type { Mock } from 'vitest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ENVELOPE_SCHEMA_ID } from './envelope';
import { resolveEnvelope } from './envelopeLoader';
import {
  clearManifestCache,
  fetchManifestByATag,
  fetchManifestForEvent,
  getCachedManifest,
  parentResolver,
  registerManifestAt,
} from './lookup';

vi.mock('@stufftr/signer', () => ({ fetchEvents: vi.fn() }));

import { fetchEvents } from '@stufftr/signer';

const fetchEventsMock = fetchEvents as Mock;
const FORMAT = 'json-render@0.24';
const alice = 'a'.repeat(64);
const bob = 'b'.repeat(64);
const carol = 'c'.repeat(64);

const postType = (id: string, field: string, more: Record<string, unknown> = {}) => ({
  $schema: ENVELOPE_SCHEMA_ID,
  id,
  version: '1.0.0',
  ...more,
  body: [
    {
      format: FORMAT,
      spec: {
        root: 'post',
        elements: {
          post: {
            type: 'StrPost',
            props: { publishFormats: [{ id: 'k1', label: 'Note', kinds: [1], default: true }] },
            children: [field],
          },
          [field]: {
            type: 'StrTextarea',
            props: { type: 'string', mapTo: [{ kind: 1, target: 'content' }] },
            children: [],
          },
        },
      },
    },
  ],
});

const child = (id: string, parent: string) => ({
  $schema: ENVELOPE_SCHEMA_ID,
  id,
  version: '1.0.0',
  extends: parent,
  body: [{ format: FORMAT, spec: { elements: {} } }],
});

const event = (content: Record<string, unknown>, pubkey: string, createdAt = 100) => ({
  kind: 30078,
  pubkey,
  id: `${pubkey.slice(0, 4)}-${String(content.id)}`,
  created_at: createdAt,
  tags: [['d', `stufftr:${String(content.id)}`]],
  content: JSON.stringify(content),
});

const relaysWith = (events: ReturnType<typeof event>[]) =>
  fetchEventsMock.mockImplementation(async (filter: { authors?: string[]; '#d'?: string[] }) =>
    events.filter(
      (e) =>
        (!filter.authors || filter.authors.includes(e.pubkey)) &&
        e.tags.some((t) => t[0] === 'd' && filter['#d']?.includes(t[1] ?? ''))
    )
  );

describe('manifests by author (#705, fourth review)', () => {
  beforeEach(() => {
    clearManifestCache();
    vi.clearAllMocks();
  });

  it('doesn’t cache another author’s manifest, found by its d tag, under the asked address', async () => {
    relaysWith([event(postType('shared', 'body'), bob)]);
    const asked = `30078:${alice}:stufftr:shared`;
    const found = await fetchManifestByATag(asked, undefined, true);
    expect(found?.pubkey).toBe(bob);
    expect(getCachedManifest(asked)).toBeUndefined();
    expect(await fetchManifestByATag(asked, undefined, false)).toBeUndefined();
  });

  it('looks a bare id deep in a chain up at the author of the manifest naming it', async () => {
    // Alice extends Bob's by address; Bob's extends "base", which both Bob and Carol published
    relaysWith([
      event(child('bobs', 'base'), bob),
      event(postType('base', 'by-bob'), bob),
      // Carol's is newer: any author's newest would be hers
      event(postType('base', 'by-carol'), carol, 200),
    ]);
    const alices = child('alices', `30078:${bob}:stufftr:bobs`);
    const loaded = await resolveEnvelope(alices, parentResolver(alice));
    expect(loaded.post?.fields.map((f) => f.id)).toEqual(['by-bob']);
  });

  it('registering a manifest only an element uses keeps the others cached', async () => {
    relaysWith([event(postType('kept', 'body'), alice)]);
    const address = `30078:${alice}:stufftr:kept`;
    await fetchManifestByATag(address);
    const remove = registerManifestAt('str-post-manifest-1', postType('draft', 'body'));
    expect(getCachedManifest(address)).toBeDefined();
    remove();
    expect(getCachedManifest(address)).toBeDefined();
  });

  it('an address gives its author’s manifest or none, not another’s at its d tag (#783)', async () => {
    relaysWith([event(postType('shared', 'body'), bob)]);
    expect(await fetchManifestByATag(`30078:${alice}:stufftr:shared`)).toBeUndefined();
    // A bare id is anyone's to choose
    expect((await fetchManifestByATag('shared'))?.pubkey).toBe(bob);
  });

  it('an exact request isn’t answered by a concurrent one falling back to any author', async () => {
    relaysWith([event(postType('shared', 'body'), bob)]);
    const address = `30078:${alice}:stufftr:shared`;
    const [fallback, exact] = await Promise.all([
      fetchManifestByATag(address, undefined, true),
      fetchManifestForEvent({ kind: 1, pubkey: alice, tags: [['a', address]] }),
    ]);
    expect(fallback?.pubkey).toBe(bob);
    expect(exact?.source).not.toBe('address');
  });

  it('a newer version from a slower relay replaces the cached one', async () => {
    const older = event(postType('moving', 'old'), alice, 100);
    const newer = event(postType('moving', 'new'), alice, 200);
    let late: (events: unknown[]) => void = () => undefined;
    fetchEventsMock.mockImplementationOnce(
      async (_f: unknown, _r: unknown, options?: { onUpdate?: (e: unknown[]) => void }) => {
        late = (events) => options?.onUpdate?.(events);
        return [older];
      }
    );
    const address = `30078:${alice}:stufftr:moving`;
    expect((await fetchManifestByATag(address))?.manifest.fields.map((f) => f.id)).toEqual(['old']);
    late([older, newer]);
    expect(getCachedManifest(address)).toBeUndefined();
    relaysWith([older, newer]);
    expect((await fetchManifestByATag(address))?.manifest.fields.map((f) => f.id)).toEqual(['new']);
  });
});
