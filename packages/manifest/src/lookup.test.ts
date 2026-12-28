import type { Mock } from 'vitest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ENVELOPE_SCHEMA_ID } from './envelope';
// The module under test
import {
  clearManifestCache,
  fetchManifestAt,
  fetchManifestByATag,
  fetchManifestForEvent,
  fetchParentEnvelope,
  getCachedManifest,
  registerManifestAt,
} from './lookup';
import { buildManifestATag, manifestLabelTags } from './nip78';

// Mock the signer, which provides fetchEvents
const hints = vi.hoisted(() => ({ allowed: true }));
vi.mock('@stufftr/signer', () => ({
  fetchEvents: vi.fn(),
  DEFAULT_RELAYS: ['wss://default.example'],
  allowedRelayHints: (urls: string[]) => (hints.allowed ? urls : []),
}));

import { fetchEvents } from '@stufftr/signer';
import type { Envelope } from './envelope';
import { registerEnvelope } from './envelopeRegistry';

const fetchEventsMock = fetchEvents as Mock;

type Props = Record<string, unknown>;

const FORMAT = 'json-render@0.24';
const KIND1 = [{ id: 'kind1', label: 'Note', kinds: [1], default: true }];

/** A post type's envelope: a `StrPost` with these fields (element id → type and props) */
const postType = (
  id: string,
  fields: Record<string, { type: string; props: Props }>,
  more: Props = {}
): Props => ({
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
            props: { publishFormats: KIND1 },
            children: Object.keys(fields),
          },
          ...Object.fromEntries(
            Object.entries(fields).map(([key, field]) => [key, { ...field, children: [] }])
          ),
        },
      },
    },
  ],
});

/** A child envelope: only what it changes, over the post types `extends` names */
const childType = (id: string, parents: string | string[], elements: Props = {}, more = {}) => ({
  $schema: ENVELOPE_SCHEMA_ID,
  id,
  version: '2.0.0',
  extends: parents,
  ...more,
  body: [{ format: FORMAT, spec: { elements } }],
});

const text = (props: Props = {}) => ({
  type: 'StrTextarea',
  props: { type: 'string', mapTo: [{ kind: 1, target: 'content' }], ...props },
});

/** A signed kind 30078 event holding an envelope (or any content), as relays return it */
const manifestEvent = (
  content: Props,
  pubkey: string,
  id: string,
  createdAt = 100,
  dTag = `stufftr:${String(content.id)}`
) => ({
  kind: 30078,
  pubkey,
  id,
  created_at: createdAt,
  tags: [['d', dTag]],
  content: JSON.stringify(content),
});

type ManifestEvent = ReturnType<typeof manifestEvent>;

/** Relays holding these manifest events; answers by author and d-tag like a relay */
const relaysWith = (events: ManifestEvent[]) =>
  fetchEventsMock.mockImplementation(async (filter: { authors?: string[]; '#d'?: string[] }) =>
    events.filter(
      (e) =>
        (!filter.authors || filter.authors.includes(e.pubkey)) &&
        e.tags.some((t) => t[0] === 'd' && filter['#d']?.includes(t[1] ?? ''))
    )
  );

describe('manifest helper', () => {
  const manifest = postType('test-manifest', { content: text() });

  beforeEach(() => {
    clearManifestCache();
    vi.clearAllMocks();
  });

  it('fetches a post type by a-tag, as its headless post, and caches it', async () => {
    const pubkey = 'a'.repeat(64);
    const aTag = buildManifestATag(pubkey, 'test-manifest');
    fetchEventsMock.mockResolvedValueOnce([manifestEvent(manifest, pubkey, 'evt1')]);

    const stored = await fetchManifestByATag(aTag, ['wss://relay.test']);
    expect(stored?.manifest.id).toBe('test-manifest');
    expect(stored?.manifest.fields.map((f) => f.id)).toEqual(['content']);
    expect(getCachedManifest(aTag)?.manifest.id).toBe('test-manifest');
  });

  it('dedupes concurrent fetches', async () => {
    const pubkey = 'a'.repeat(64);
    const aTag = buildManifestATag(pubkey, 'test-manifest');
    let resolver: ((value: ManifestEvent[]) => void) | undefined;
    const p = new Promise<ManifestEvent[]>((resolve) => {
      resolver = resolve;
    });
    fetchEventsMock.mockImplementationOnce(() => p);

    const p1 = fetchManifestByATag(aTag);
    const p2 = fetchManifestByATag(aTag);
    if (!resolver) throw new Error('Expected manifest fetch promise resolver to be assigned.');
    resolver([manifestEvent(manifest, pubkey, 'evt1')]);

    const [r1, r2] = await Promise.all([p1, p2]);
    expect(r1).toBeDefined();
    expect(r2).toBe(r1);
    expect(fetchEventsMock.mock.calls.length).toBe(1);
  });

  it('prefers the latest manifest event when relays return stale versions too', async () => {
    const pubkey = 'a'.repeat(64);
    fetchEventsMock.mockResolvedValueOnce([
      manifestEvent({ ...manifest, version: '1.0.0' }, pubkey, 'evt-old', 100),
      manifestEvent({ ...manifest, version: '2.0.0' }, pubkey, 'evt-new', 200),
    ]);
    const stored = await fetchManifestByATag(buildManifestATag(pubkey, 'test-manifest'));
    expect(stored?.manifest.version).toBe('2.0.0');
    expect(stored?.eventId).toBe('evt-new');
  });

  it('gives no post for a page of components (no StrPost)', async () => {
    const page = {
      $schema: ENVELOPE_SCHEMA_ID,
      id: 'page',
      version: '1',
      body: [{ format: FORMAT, spec: { root: 'f', elements: { f: { type: 'StrFeed' } } } }],
    };
    fetchEventsMock.mockResolvedValueOnce([manifestEvent(page, 'd'.repeat(64), 'evt')]);
    expect(await fetchManifestByATag(buildManifestATag('d'.repeat(64), 'page'))).toBeUndefined();
  });
});

describe('a post type a page places inline (#802)', () => {
  const pubkey = 'a'.repeat(64);
  const mapTo = [{ kind: 30078, target: 'content' }];
  const page = {
    $schema: ENVELOPE_SCHEMA_ID,
    id: 'zine',
    version: '1',
    fields: [{ id: 'note', type: 'string', mapTo }],
    body: [
      {
        format: FORMAT,
        spec: {
          root: 'page',
          elements: {
            page: { type: 'StrTabs', props: {}, children: ['review', 'list'] },
            review: { type: 'StrPost', props: { title: 'Review' }, children: ['note'] },
            note: { type: 'StrTextarea', props: {}, children: [] },
            list: { type: 'StrFeed', props: {}, children: [] },
          },
        },
      },
    ],
  };
  const address = buildManifestATag(pubkey, 'zine');

  beforeEach(() => {
    clearManifestCache();
    vi.clearAllMocks();
    relaysWith([manifestEvent(page, pubkey, 'zine-event')]);
  });

  it('is found by `<address>#<element id>`, with the kinds its fields map to', async () => {
    const stored = await fetchManifestByATag(`${address}#review`);
    expect(stored?.manifest.id).toBe('zine#review');
    expect(stored?.manifest.fields.flatMap((f) => f.mapTo.map((t) => t.kind))).toEqual([30078]);
    // The relays are asked for the page, whose d-tag has no `#`
    expect(fetchEventsMock.mock.calls[0]?.[0]['#d']).toEqual(['stufftr:zine']);
    expect(await fetchManifestByATag(`${address}#list`)).toBeUndefined();
    expect(await fetchManifestByATag(`${address}#nope`)).toBeUndefined();
  });

  it('is the post type of an event whose labels name it', async () => {
    const event = (tags: string[][]) => ({ kind: 30078, pubkey, tags });
    const labels = manifestLabelTags('zine#review');
    const named = await fetchManifestForEvent(
      event([['a', address], ...labels, ['l', 'review', 'stufftr.part']])
    );
    expect(named).toMatchObject({ source: 'address', ref: `${address}#review` });
    expect(named?.envelope?.id).toBe('zine#review');
    // Without the page's address (it wasn't published yet): by the manifest label
    const labelled = await fetchManifestForEvent(event(labels));
    expect(labelled).toMatchObject({ source: 'other', ref: `${address}#review` });
  });

  it('is cached beside the page, and read again when the page changes', async () => {
    const first = await fetchManifestByATag(`${address}#review`);
    expect(await fetchManifestByATag(`${address}#review`)).toBe(first);
    expect(fetchEventsMock).toHaveBeenCalledTimes(1);
    expect(getCachedManifest(address)).toBeUndefined();
    const remove = registerManifestAt(address, { ...page, version: '2' });
    expect((await fetchManifestByATag(`${address}#review`))?.manifest.version).toBe('2');
    remove();
  });
});

describe('fetchManifestByATag (inheritance)', () => {
  const pubkey = 'a'.repeat(64);
  const parent = postType(
    'base-review',
    { body: text({ label: 'Review', placeholder: 'Write your review...', required: true }) },
    { metadata: { name: 'Base Review' } }
  );
  const child = childType(
    'restaurant-review',
    buildManifestATag(pubkey, 'base-review'),
    { body: { props: { label: 'Restaurant Review' } } },
    { metadata: { name: 'Restaurant Review' } }
  );

  beforeEach(() => {
    clearManifestCache();
    fetchEventsMock.mockReset();
  });

  it('returns the post as it is when there is no extends', async () => {
    relaysWith([manifestEvent(parent, pubkey, 'evt-parent')]);
    const stored = await fetchManifestByATag(buildManifestATag(pubkey, 'base-review'));
    expect(stored?.manifest.id).toBe('base-review');
  });

  it('merges the child over its parent', async () => {
    relaysWith([manifestEvent(child, pubkey, 'evt-child'), manifestEvent(parent, pubkey, 'p')]);
    const stored = await fetchManifestByATag(buildManifestATag(pubkey, 'restaurant-review'));
    expect(stored?.manifest.id).toBe('restaurant-review');
    expect(stored?.manifest.version).toBe('2.0.0');
    expect(stored?.manifest.metadata?.name).toBe('Restaurant Review');
    const body = stored?.manifest.fields.find((f) => f.id === 'body');
    expect(body?.metadata?.label).toBe('Restaurant Review');
    expect(body?.metadata?.placeholder).toBe('Write your review...');
  });

  it('takes a parent the app registered before relays', async () => {
    registerEnvelope(
      postType('app-base', { body: text({ label: 'From the app' }) }) as unknown as Envelope
    );
    const own = childType('app-child', 'app-base');
    relaysWith([manifestEvent(own, 'c'.repeat(64), 'evt-own')]);
    const stored = await fetchManifestByATag(buildManifestATag('c'.repeat(64), 'app-child'));
    expect(stored?.manifest.fields.find((f) => f.id === 'body')?.metadata?.label).toBe(
      'From the app'
    );
    // Only the child was asked for: the parent came from the app
    expect(fetchEventsMock).toHaveBeenCalledTimes(1);
  });

  it('gives no post when extends makes a cycle', async () => {
    const selfRef = buildManifestATag(pubkey, 'cyclic');
    relaysWith([manifestEvent(childType('cyclic', selfRef), pubkey, 'evt-cyclic')]);
    expect(await fetchManifestByATag(selfRef)).toBeUndefined();
  });

  it('gives no post when the parent holding the StrPost cannot be fetched', async () => {
    relaysWith([manifestEvent(child, pubkey, 'evt-child')]);
    expect(
      await fetchManifestByATag(buildManifestATag(pubkey, 'restaurant-review'))
    ).toBeUndefined();
  });

  it('returns undefined when the root manifest cannot be fetched', async () => {
    fetchEventsMock.mockResolvedValue([]);
    expect(await fetchManifestByATag(buildManifestATag(pubkey, 'missing'))).toBeUndefined();
  });

  it('merges several parents left to right, the rightmost winning', async () => {
    const coffee = postType('coffee-review', {
      notes: text({ label: 'Tasting Notes', placeholder: 'From coffee parent' }),
      origin: {
        type: 'StrText',
        props: { type: 'string', mapTo: [{ kind: 1, target: 'tag', tagName: 'origin' }] },
      },
    });
    const cafe = postType('cafe-visit', {
      notes: text({ placeholder: 'From cafe parent' }),
      location: {
        type: 'StrText',
        props: { type: 'string', mapTo: [{ kind: 1, target: 'tag', tagName: 'where' }] },
      },
    });
    const combined = childType('coffee-in-cafe', [
      buildManifestATag(pubkey, 'coffee-review'),
      buildManifestATag(pubkey, 'cafe-visit'),
    ]);
    relaysWith([
      manifestEvent(combined, pubkey, 'evt-combined'),
      manifestEvent(coffee, pubkey, 'evt-coffee'),
      manifestEvent(cafe, pubkey, 'evt-cafe'),
    ]);

    const stored = await fetchManifestByATag(buildManifestATag(pubkey, 'coffee-in-cafe'));
    // `children` is an id list: the rightmost parent's wins (a child writes "..." to keep them)
    expect(stored?.manifest.fields.map((f) => f.id)).toEqual(['notes', 'location']);
    // Props merge: the rightmost parent's placeholder, the earlier one's label
    const notes = stored?.manifest.fields.find((f) => f.id === 'notes');
    expect(notes?.metadata?.placeholder).toBe('From cafe parent');
    expect(notes?.metadata?.label).toBe('Tasting Notes');
  });
});

describe('fetchManifestForEvent', () => {
  const review = (author: string, tagName: string) =>
    postType('beer-review-v1', {
      text: text(),
      score: {
        type: 'StrText',
        props: {
          type: 'number',
          schema: { minimum: 1, maximum: 5 },
          mapTo: [{ kind: 1, target: 'tag', tagName }],
        },
      },
      by: {
        type: 'StrText',
        props: { type: 'string', mapTo: [{ kind: 1, target: 'tag', tagName: author }] },
      },
    });
  const alice = 'a'.repeat(64);
  const bob = 'b'.repeat(64);
  const event = (pubkey: string, tags: string[][]) => ({ kind: 1, pubkey, tags });

  beforeEach(() => {
    clearManifestCache();
    fetchEventsMock.mockReset();
  });

  it('uses the exact manifest of the a tag', async () => {
    relaysWith([manifestEvent(review('x', 'rating'), bob, 'm1')]);
    const found = await fetchManifestForEvent(
      event(alice, [['a', buildManifestATag(bob, 'beer-review-v1')]])
    );
    expect(found?.source).toBe('address');
    expect(found?.pubkey).toBe(bob);
  });

  it("finds an unpublished manifest's posts by label, from any author when it fits", async () => {
    relaysWith([manifestEvent(review('x', 'rating'), bob, 'm1')]);
    const found = await fetchManifestForEvent(
      event(alice, [...manifestLabelTags('beer-review-v1'), ['rating', '4']])
    );
    expect(found?.source).toBe('other');
    expect(found?.pubkey).toBe(bob);
  });

  it('prefers a registered manifest to other authors, and skips ones that do not fit', async () => {
    relaysWith([manifestEvent(review('x', 'stars'), bob, 'm1')]);
    const tags = [...manifestLabelTags('beer-review-v1'), ['rating', '4']];
    const stored = await fetchManifestByATag(buildManifestATag(bob, 'beer-review-v1'));
    const rating = stored && {
      ...stored.manifest,
      fields: stored.manifest.fields.map((f) =>
        f.id === 'score'
          ? { ...f, mapTo: [{ kind: 1, target: 'tag' as const, tagName: 'rating' }] }
          : f
      ),
    };
    clearManifestCache();
    const registered = () => rating;
    expect((await fetchManifestForEvent(event(alice, tags), { registered }))?.source).toBe(
      'registered'
    );
    // Bob's manifest maps `stars`, the event has `rating`: not the one it was made with
    expect(await fetchManifestForEvent(event(alice, tags))).toBeUndefined();
  });
});

describe('reading envelopes only (#651, #698, ADR-0018)', () => {
  const manifest = postType('m', { content: text() });

  beforeEach(() => {
    clearManifestCache();
    fetchEventsMock.mockReset();
  });

  it('takes the newest event that is an envelope, past a newer older-format one', async () => {
    const envelope = manifestEvent(manifest, 'd'.repeat(64), 'new', 100);
    const older = { ...envelope, id: 'old', created_at: 200, content: '{"id":"m","fields":[]}' };
    fetchEventsMock.mockResolvedValue([older, envelope]);
    const stored = await fetchManifestByATag(buildManifestATag('d'.repeat(64), 'm'));
    expect(stored?.eventId).toBe('new');
  });

  it('asks relays only for stufftr:<id>, also for an old nostr-post: link (#651)', async () => {
    fetchEventsMock.mockResolvedValue([manifestEvent(manifest, 'd'.repeat(64), 'v2')]);
    const stored = await fetchManifestByATag(
      `30078:${'d'.repeat(64)}:nostr-post:m`,
      undefined,
      false
    );
    expect(stored?.eventId).toBe('v2');
    expect(fetchEventsMock).toHaveBeenCalledWith(
      { kinds: [30078], authors: ['d'.repeat(64)], '#d': ['stufftr:m'] },
      undefined,
      expect.anything()
    );
    for (const [filter] of fetchEventsMock.mock.calls) {
      expect((filter as { '#d': string[] })['#d']).not.toContain('nostr-post:m');
    }
  });

  it.each([
    ['newer', 200],
    ['as old', 100],
  ])(
    'reads an old post’s nostr-post: link as the envelope while the old event is %s (#652)',
    async (_when, oldTime) => {
      const current = manifestEvent(manifest, 'd'.repeat(64), 'v2', 100);
      // The untouched old event, still on relays for sites on the old bundle
      const old = manifestEvent(
        { id: 'm', fields: [] },
        'd'.repeat(64),
        'v1',
        oldTime,
        'nostr-post:m'
      );
      fetchEventsMock.mockResolvedValue([old, current]);
      const stored = await fetchManifestByATag(`30078:${'d'.repeat(64)}:nostr-post:m`);
      expect(stored?.eventId).toBe('v2');
      expect(stored?.dTag).toBe('stufftr:m');
    }
  );

  it('tries the extending manifest’s author first for a bare parent id', async () => {
    const ME = 'f'.repeat(64);
    const parent = (author: string) =>
      postType('base', { f: text() }, { metadata: { name: `by ${author}` } });
    const events = [
      manifestEvent(childType('child', 'base'), ME, 'child', 300),
      manifestEvent(parent('other'), 'e'.repeat(64), 'other-base', 200),
      manifestEvent(parent('me'), ME, 'my-base', 100),
    ];
    relaysWith(events);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const stored = await fetchManifestByATag(buildManifestATag(ME, 'child'));
    expect(stored?.manifest.metadata?.name).toBe('by me');
    expect(warn).not.toHaveBeenCalled();

    // Not by the author: any author's, with a warning
    clearManifestCache();
    events.splice(2, 1);
    const fallback = await fetchManifestByATag(buildManifestATag(ME, 'child'));
    expect(fallback?.manifest.metadata?.name).toBe('by other');
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('bare id'));
    warn.mockRestore();
  });
});

describe('an naddr’s relay hints (review 6482859972)', () => {
  const pubkey = 'd'.repeat(64);
  const HINT = 'wss://hint.example';
  const naddr = async (id: string) => {
    const { encodeNaddr } = await import('@stufftr/core/nostr/nip19');
    return encodeNaddr(`30078:${pubkey}:stufftr:${id}`, [HINT, 'ws://127.0.0.1:7777']) ?? '';
  };
  // Only the relay the hint names has it
  const onHint = (id: string) =>
    fetchEventsMock.mockImplementation(async (_filter: unknown, relays?: string[]) =>
      relays?.includes(HINT)
        ? [
            {
              id: 'e',
              kind: 30078,
              pubkey,
              created_at: 1,
              tags: [['d', `stufftr:${id}`]],
              content: JSON.stringify(postType(id, { t: text() })),
            },
          ]
        : []
    );
  beforeEach(() => {
    clearManifestCache();
    fetchEventsMock.mockReset();
    hints.allowed = true;
  });

  it('are where a manifest and a parent are read; public ones only', async () => {
    onHint('hinted');
    const ref = await naddr('hinted');
    expect((await fetchManifestAt(ref))?.id).toBe('hinted');
    expect((await fetchParentEnvelope(ref))?.id).toBe('hinted');
    for (const [, relays] of fetchEventsMock.mock.calls)
      expect(relays).toEqual(['wss://default.example', HINT]);
  });

  it('are not asked while the device asks about relays pages name', async () => {
    onHint('asked');
    hints.allowed = false;
    expect(await fetchManifestAt(await naddr('asked'))).toBeUndefined();
  });

  it('are asked while the plain address, which doesn’t find it, is still loading', async () => {
    onHint('both');
    const plain = fetchManifestByATag(`30078:${pubkey}:stufftr:both`, undefined, false);
    const hinted = fetchManifestByATag(await naddr('both'), undefined, false);
    expect(await plain).toBeUndefined();
    expect((await hinted)?.manifest.id).toBe('both');
  });
});
