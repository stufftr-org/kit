import type { Mock } from 'vitest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
// The module under test
import {
  clearManifestCache,
  fetchManifestByATag,
  fetchManifestForEvent,
  getCachedManifest,
} from './lookup';
import { buildManifestATag, manifestLabelTags, manifestToEvent } from './nip78';
import type { NostrPostManifest } from './types';

// Mock the signer, which provides fetchEvents
vi.mock('@stufftr/signer', () => ({
  fetchEvents: vi.fn(),
}));

import { fetchEvents } from '@stufftr/signer';

type ManifestEvent = ReturnType<typeof manifestToEvent> & { id: string };

const fetchEventsMock = fetchEvents as Mock;

const buildSignedManifestEvent = (
  nextManifest: NostrPostManifest,
  pubkey: string,
  id: string,
  createdAt?: number
): ManifestEvent => {
  const event = manifestToEvent(nextManifest, pubkey);

  return {
    ...event,
    id,
    created_at: createdAt ?? event.created_at,
  };
};

describe('manifest helper', () => {
  const manifest: NostrPostManifest = {
    id: 'test-manifest',
    version: '1.0.0',
    publishFormats: [
      {
        id: 'hybrid',
        label: 'Hybrid',
        kinds: [1, 30078],
        default: true,
        userSelectable: true,
      },
    ],
    fields: [
      {
        id: 'content',
        type: 'string',
        uiPlugin: 'textarea',
        mapTo: [{ kind: 1, target: 'content' }],
      },
    ],
  };

  beforeEach(() => {
    // clear cache and reset mocks
    clearManifestCache();
    vi.clearAllMocks();
  });

  it('fetches manifest by a-tag and caches result', async () => {
    const pubkey = 'pubkey123';
    const aTag = buildManifestATag(pubkey, manifest.id);

    const signed = buildSignedManifestEvent(manifest, pubkey, 'evt1');

    fetchEventsMock.mockResolvedValueOnce([signed]);

    const stored = await fetchManifestByATag(aTag, ['wss://relay.test']);
    expect(stored).toBeDefined();
    expect(stored?.manifest.id).toBe(manifest.id);

    // should be cached
    const cached = getCachedManifest(aTag);
    expect(cached).toBeDefined();
    expect(cached?.manifest.id).toBe(manifest.id);
  });

  it('dedupes concurrent fetches', async () => {
    const pubkey = 'pubkey123';
    const aTag = buildManifestATag(pubkey, manifest.id);

    const signed = buildSignedManifestEvent(manifest, pubkey, 'evt1');

    // Delay the resolution so concurrent calls overlap
    let resolver: ((value: ManifestEvent[]) => void) | undefined;
    const p = new Promise<ManifestEvent[]>((resolve) => {
      resolver = resolve;
    });
    fetchEventsMock.mockImplementationOnce(() => p);

    const p1 = fetchManifestByATag(aTag);
    const p2 = fetchManifestByATag(aTag);

    // resolve underlying fetch
    if (!resolver) {
      throw new Error('Expected manifest fetch promise resolver to be assigned.');
    }
    resolver([signed]);

    const [r1, r2] = await Promise.all([p1, p2]);
    expect(r1).toBeDefined();
    expect(r2).toBeDefined();

    // fetchEvents should have been called only once
    expect(fetchEventsMock.mock.calls.length).toBe(1);
  });

  it('prefers the latest manifest event when relays return stale versions too', async () => {
    const pubkey = 'pubkey123';
    const aTag = buildManifestATag(pubkey, manifest.id);

    const older = buildSignedManifestEvent(
      { ...manifest, version: '1.0.0' },
      pubkey,
      'evt-old',
      100
    );

    const latest = buildSignedManifestEvent(
      { ...manifest, version: '2.0.0' },
      pubkey,
      'evt-new',
      200
    );

    fetchEventsMock.mockResolvedValueOnce([older, latest]);

    const stored = await fetchManifestByATag(aTag, ['wss://relay.test']);

    expect(stored?.manifest.version).toBe('2.0.0');
    expect(stored?.eventId).toBe('evt-new');
  });
});

describe('fetchManifestByATag (inheritance)', () => {
  const pubkey = 'pubkey123';

  const parentManifest: NostrPostManifest = {
    id: 'base-review',
    version: '1.0.0',
    publishFormats: [{ id: 'kind1', label: 'Note', kinds: [1], default: true }],
    fields: [
      {
        id: 'body',
        type: 'string',
        uiPlugin: 'textarea',
        mapTo: [{ kind: 1, target: 'content' }],
        required: true,
        metadata: { label: 'Review', placeholder: 'Write your review...' },
      },
    ],
    metadata: { name: 'Base Review' },
  };

  const childManifest: NostrPostManifest = {
    id: 'restaurant-review',
    version: '2.0.0',
    extends: buildManifestATag(pubkey, 'base-review'),
    fields: [
      {
        id: 'body',
        type: 'string',
        uiPlugin: 'textarea',
        mapTo: [{ kind: 1, target: 'content' }],
        required: true,
        metadata: { label: 'Restaurant Review' }, // overrides parent label
      },
    ],
    metadata: { name: 'Restaurant Review' },
  };

  beforeEach(() => {
    clearManifestCache();
    vi.clearAllMocks();
  });

  it('returns the manifest as-is when there is no extends', async () => {
    const aTag = buildManifestATag(pubkey, parentManifest.id);
    fetchEventsMock.mockResolvedValueOnce([
      buildSignedManifestEvent(parentManifest, pubkey, 'evt-parent'),
    ]);

    const stored = await fetchManifestByATag(aTag, ['wss://relay.test']);
    expect(stored?.manifest.id).toBe('base-review');
    expect(stored?.manifest.extends).toBeUndefined();
  });

  it('resolves child onto parent when extends is set', async () => {
    const childATag = buildManifestATag(pubkey, childManifest.id);
    const parentATag = buildManifestATag(pubkey, parentManifest.id);

    // First call: child; second call: parent
    fetchEventsMock
      .mockResolvedValueOnce([buildSignedManifestEvent(childManifest, pubkey, 'evt-child')])
      .mockResolvedValueOnce([buildSignedManifestEvent(parentManifest, pubkey, 'evt-parent')]);

    const stored = await fetchManifestByATag(childATag, ['wss://relay.test']);

    expect(stored).toBeDefined();
    // Child id/version preserved
    expect(stored?.manifest.id).toBe('restaurant-review');
    expect(stored?.manifest.version).toBe('2.0.0');
    // extends stripped from resolved manifest
    expect(stored?.manifest.extends).toBeUndefined();
    // Parent-only metadata preserved (shallow merge)
    expect(stored?.manifest.metadata?.name).toBe('Restaurant Review'); // child wins
    // Field metadata shallow-merged: child label wins, parent placeholder preserved
    const bodyField = stored?.manifest.fields.find((f) => f.id === 'body');
    expect(bodyField?.metadata?.label).toBe('Restaurant Review');
    expect(bodyField?.metadata?.placeholder).toBe('Write your review...');

    void parentATag; // parentATag used implicitly via extends
  });

  it('stops and warns when a cycle is detected', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

    const selfRef = buildManifestATag(pubkey, 'cyclic');
    const cyclicManifest: NostrPostManifest = {
      id: 'cyclic',
      version: '1.0.0',
      extends: selfRef,
      fields: [
        {
          id: 'body',
          type: 'string',
          uiPlugin: 'textarea',
          mapTo: [{ kind: 1, target: 'content' }],
        },
      ],
    };

    fetchEventsMock.mockResolvedValue([
      buildSignedManifestEvent(cyclicManifest, pubkey, 'evt-cyclic'),
    ]);

    const stored = await fetchManifestByATag(selfRef, ['wss://relay.test']);

    // Returns the child as-is (not undefined), cycle was broken
    expect(stored?.manifest.id).toBe('cyclic');
    expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('cyclic'));

    warnSpy.mockRestore();
  });

  it('returns child as-is when parent cannot be fetched', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

    const childATag = buildManifestATag(pubkey, childManifest.id);

    // Child found, parent not found
    fetchEventsMock
      .mockResolvedValueOnce([buildSignedManifestEvent(childManifest, pubkey, 'evt-child')])
      .mockResolvedValue([]); // parent fetch returns nothing

    const stored = await fetchManifestByATag(childATag, ['wss://relay.test']);

    expect(stored?.manifest.id).toBe('restaurant-review');
    expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('Could not fetch any parent'));

    warnSpy.mockRestore();
  });

  it('returns undefined when the root manifest cannot be fetched', async () => {
    fetchEventsMock.mockResolvedValue([]);

    const stored = await fetchManifestByATag(buildManifestATag(pubkey, 'missing'), [
      'wss://relay.test',
    ]);
    expect(stored).toBeUndefined();
  });

  it('merges multiple parents when extends is an array (rightmost wins on conflict)', async () => {
    const coffeeManifest: NostrPostManifest = {
      id: 'coffee-review',
      version: '1.0.0',
      fields: [
        {
          id: 'notes',
          type: 'string',
          uiPlugin: 'textarea',
          mapTo: [{ kind: 1, target: 'content' }],
          metadata: { label: 'Tasting Notes', placeholder: 'From coffee parent' },
        },
        {
          id: 'origin',
          type: 'string',
          uiPlugin: 'text',
          mapTo: [{ kind: 1, target: 'tag', tagName: 'origin' }],
          metadata: { label: 'Origin' },
        },
      ],
    };

    const cafeManifest: NostrPostManifest = {
      id: 'cafe-visit',
      version: '1.0.0',
      fields: [
        {
          id: 'notes',
          type: 'string',
          uiPlugin: 'textarea',
          mapTo: [{ kind: 1, target: 'content' }],
          // conflicts with coffee's 'notes' — cafe is rightmost so its placeholder wins
          metadata: { label: 'Notes', placeholder: 'From cafe parent' },
        },
        {
          id: 'location',
          type: 'geo',
          uiPlugin: 'geo',
          mapTo: [{ kind: 1, target: 'tag', tagName: 'g' }],
          metadata: { label: 'Location' },
        },
      ],
    };

    const combinedManifest: NostrPostManifest = {
      id: 'coffee-in-cafe',
      version: '1.0.0',
      extends: [
        buildManifestATag(pubkey, 'coffee-review'),
        buildManifestATag(pubkey, 'cafe-visit'),
      ],
      fields: [], // no extra fields of its own
    };

    const combinedATag = buildManifestATag(pubkey, 'coffee-in-cafe');
    const coffeeATag = buildManifestATag(pubkey, 'coffee-review');
    const cafeATag = buildManifestATag(pubkey, 'cafe-visit');

    fetchEventsMock
      // combined manifest fetch
      .mockResolvedValueOnce([buildSignedManifestEvent(combinedManifest, pubkey, 'evt-combined')])
      // coffee-review fetch (first parent)
      .mockResolvedValueOnce([buildSignedManifestEvent(coffeeManifest, pubkey, 'evt-coffee')])
      // cafe-visit fetch (second parent)
      .mockResolvedValueOnce([buildSignedManifestEvent(cafeManifest, pubkey, 'evt-cafe')]);

    const stored = await fetchManifestByATag(combinedATag, ['wss://relay.test']);

    expect(stored?.manifest.id).toBe('coffee-in-cafe');
    expect(stored?.manifest.extends).toBeUndefined();

    const fieldIds = stored?.manifest.fields.map((f) => f.id);
    // Both parent-only fields are present
    expect(fieldIds).toContain('origin'); // from coffee
    expect(fieldIds).toContain('location'); // from cafe

    // 'notes' field exists once (not duplicated)
    expect(fieldIds?.filter((id) => id === 'notes')).toHaveLength(1);

    // Rightmost parent (cafe-visit) wins on the conflicting placeholder
    const notesField = stored?.manifest.fields.find((f) => f.id === 'notes');
    expect(notesField?.metadata?.placeholder).toBe('From cafe parent');

    void coffeeATag;
    void cafeATag;
  });
});

describe('fetchManifestForEvent', () => {
  const review = (author: string, tagName: string): NostrPostManifest => ({
    id: 'beer-review-v1',
    version: '1.0.0',
    fields: [
      { id: 'text', type: 'string', uiPlugin: 'textarea', mapTo: [{ kind: 1, target: 'content' }] },
      {
        id: 'score',
        type: 'number',
        uiPlugin: 'stars',
        input: { value: { schema: { minimum: 1, maximum: 5 } } },
        mapTo: [{ kind: 1, target: 'tag', tagName }],
      },
      {
        id: 'by',
        type: 'string',
        uiPlugin: 'text',
        mapTo: [{ kind: 1, target: 'tag', tagName: author }],
      },
    ],
  });
  const alice = 'a'.repeat(64);
  const bob = 'b'.repeat(64);
  const event = (pubkey: string, tags: string[][]) => ({ kind: 1, pubkey, tags });
  /** Relays holding these manifest events; answers by author and d-tag like a relay */
  const relaysWith = (events: ManifestEvent[]) =>
    fetchEventsMock.mockImplementation(async (filter: { authors?: string[]; '#d'?: string[] }) =>
      events.filter(
        (e) =>
          (!filter.authors || filter.authors.includes(e.pubkey)) &&
          e.tags.some((t) => t[0] === 'd' && filter['#d']?.includes(t[1] ?? ''))
      )
    );

  beforeEach(() => {
    clearManifestCache();
    fetchEventsMock.mockReset();
  });

  it('uses the exact manifest of the a tag', async () => {
    relaysWith([buildSignedManifestEvent(review('x', 'rating'), bob, 'm1')]);
    const found = await fetchManifestForEvent(
      event(alice, [['a', buildManifestATag(bob, 'beer-review-v1')]])
    );
    expect(found?.source).toBe('address');
    expect(found?.pubkey).toBe(bob);
  });

  it("finds an unpublished manifest's posts by label, from any author when it fits", async () => {
    relaysWith([buildSignedManifestEvent(review('x', 'rating'), bob, 'm1')]);
    const found = await fetchManifestForEvent(
      event(alice, [...manifestLabelTags('beer-review-v1'), ['rating', '4']])
    );
    expect(found?.source).toBe('other');
    expect(found?.pubkey).toBe(bob);
  });

  it('prefers a registered manifest to other authors, and skips ones that do not fit', async () => {
    relaysWith([buildSignedManifestEvent(review('x', 'stars'), bob, 'm1')]);
    const tags = [...manifestLabelTags('beer-review-v1'), ['rating', '4']];
    const registered = () => review('x', 'rating');
    expect((await fetchManifestForEvent(event(alice, tags), { registered }))?.source).toBe(
      'registered'
    );
    // Bob's manifest maps `stars`, the event has `rating`: not the one it was made with
    expect(await fetchManifestForEvent(event(alice, tags))).toBeUndefined();
  });
});

describe('reading format 2 only (#651, ADR-0018)', () => {
  beforeEach(() => {
    clearManifestCache();
    fetchEventsMock.mockReset();
  });

  it('takes the newest event that loads, past a newer format 1 one', async () => {
    const manifest: NostrPostManifest = { id: 'm', version: '1', fields: [] };
    const v2 = buildSignedManifestEvent(manifest, 'pk', 'new', 100);
    const v1 = {
      ...v2,
      id: 'old',
      created_at: 200,
      tags: [['d', 'nostr-post:m']],
      content: JSON.stringify(manifest),
    };
    fetchEventsMock.mockResolvedValue([v1, v2]);
    const stored = await fetchManifestByATag(buildManifestATag('pk', 'm'));
    expect(stored?.eventId).toBe('new');
    expect(stored?.manifest.format).toBe(2);
  });

  it('asks relays only for stufftr:<id>, also for an old nostr-post: link (#651)', async () => {
    const manifest: NostrPostManifest = { id: 'm', version: '1', fields: [] };
    fetchEventsMock.mockResolvedValue([buildSignedManifestEvent(manifest, 'pk', 'v2', 100)]);
    const stored = await fetchManifestByATag('30078:pk:nostr-post:m', undefined, false);
    expect(stored?.eventId).toBe('v2');
    expect(fetchEventsMock).toHaveBeenCalledWith(
      { kinds: [30078], authors: ['pk'], '#d': ['stufftr:m'] },
      undefined
    );
    for (const [filter] of fetchEventsMock.mock.calls) {
      expect((filter as { '#d': string[] })['#d']).not.toContain('nostr-post:m');
    }
  });

  it.each([
    ['newer', 200],
    ['as old', 100],
  ])(
    'reads an old post’s nostr-post: link as the v2 event while the v1 one is %s (#652)',
    async (_when, v1Time) => {
      const manifest: NostrPostManifest = { id: 'm', version: '1', fields: [] };
      const v2 = buildSignedManifestEvent(manifest, 'pk', 'v2', 100);
      // The untouched format 1 event, still on relays for sites on the old bundle
      const v1 = {
        ...v2,
        id: 'v1',
        created_at: v1Time,
        tags: [['d', 'nostr-post:m']],
        content: JSON.stringify({ id: 'm', version: '1', fields: [] }),
      };
      fetchEventsMock.mockResolvedValue([v1, v2]);
      const stored = await fetchManifestByATag('30078:pk:nostr-post:m');
      expect(stored?.eventId).toBe('v2');
      expect(stored?.dTag).toBe('stufftr:m');
    }
  );

  it('tries the extending manifest’s author first for a bare parent id', async () => {
    const parent = (author: string): NostrPostManifest => ({
      id: 'base',
      version: '1',
      fields: [
        { id: 'f', type: 'string', uiPlugin: 'text', mapTo: [{ kind: 1, target: 'content' }] },
      ],
      metadata: { name: `by ${author}` },
    });
    const child: NostrPostManifest = { id: 'child', version: '1', extends: 'base', fields: [] };
    const events = [
      buildSignedManifestEvent(child, 'me', 'child', 300),
      buildSignedManifestEvent(parent('other'), 'other', 'other-base', 200),
      buildSignedManifestEvent(parent('me'), 'me', 'my-base', 100),
    ];
    fetchEventsMock.mockImplementation(async (filter: { authors?: string[]; '#d'?: string[] }) =>
      events.filter(
        (e) =>
          (!filter.authors || filter.authors.includes(e.pubkey)) &&
          e.tags.some((t) => t[0] === 'd' && filter['#d']?.includes(t[1] ?? ''))
      )
    );
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const stored = await fetchManifestByATag(buildManifestATag('me', 'child'));
    expect(stored?.manifest.metadata?.name).toBe('by me');
    expect(warn).not.toHaveBeenCalled();

    // Not by the author: any author's, with a warning
    clearManifestCache();
    events.splice(2, 1);
    const fallback = await fetchManifestByATag(buildManifestATag('me', 'child'));
    expect(fallback?.manifest.metadata?.name).toBe('by other');
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('bare id'));
    warn.mockRestore();
  });
});
