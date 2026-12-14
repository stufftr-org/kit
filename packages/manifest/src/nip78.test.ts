/**
 * Unit tests for NIP-78 utilities
 */
import { describe, expect, it } from 'vitest';
import {
  buildManifestATag,
  buildManifestDTag,
  eventToManifest,
  eventUsesManifest,
  MANIFEST_D_TAG_PREFIX,
  MANIFEST_TYPE_FILTER,
  manifestATagOf,
  manifestDeleteEvent,
  manifestFitsEvent,
  manifestLabelOf,
  manifestLabelTags,
  manifestToEvent,
  NIP78_KIND,
  parseManifestATag,
  parseManifestDTag,
} from './nip78';
import type { NostrPostManifest } from './types';

describe('NIP-78 Constants', () => {
  it('should have correct NIP-78 kind', () => {
    expect(NIP78_KIND).toBe(30078);
  });

  it('should have correct manifest prefix', () => {
    expect(MANIFEST_D_TAG_PREFIX).toBe('stufftr:');
  });
});

describe('buildManifestDTag', () => {
  it('should build d-tag with prefix', () => {
    const dTag = buildManifestDTag('restaurant-review-v1');
    expect(dTag).toBe('stufftr:restaurant-review-v1');
  });

  it('should handle manifest IDs with special characters', () => {
    const dTag = buildManifestDTag('my-manifest_v1.0');
    expect(dTag).toBe('stufftr:my-manifest_v1.0');
  });
});

describe('parseManifestDTag', () => {
  it('should parse valid d-tag', () => {
    const manifestId = parseManifestDTag('stufftr:restaurant-review-v1');
    expect(manifestId).toBe('restaurant-review-v1');
  });

  it('should return undefined for invalid prefix', () => {
    const manifestId = parseManifestDTag('other-app:manifest-id');
    expect(manifestId).toBeUndefined();
  });

  it('should handle d-tags with colons in the ID', () => {
    const manifestId = parseManifestDTag('stufftr:namespace:manifest:v1');
    expect(manifestId).toBe('namespace:manifest:v1');
  });
});

describe('buildManifestATag', () => {
  it('should build a-tag in correct format', () => {
    const aTag = buildManifestATag('pubkey123', 'restaurant-review-v1');
    expect(aTag).toBe('30078:pubkey123:stufftr:restaurant-review-v1');
  });

  it('should handle long pubkeys', () => {
    const longPubkey = 'a'.repeat(64);
    const aTag = buildManifestATag(longPubkey, 'test-manifest');
    expect(aTag).toBe(`30078:${longPubkey}:stufftr:test-manifest`);
  });
});

describe('parseManifestATag', () => {
  it('should parse valid a-tag', () => {
    const ref = parseManifestATag('30078:pubkey123:stufftr:restaurant-review-v1');
    expect(ref).toEqual({
      pubkey: 'pubkey123',
      dTag: 'stufftr:restaurant-review-v1',
    });
  });

  it('should return undefined for wrong kind', () => {
    const ref = parseManifestATag('30023:pubkey123:stufftr:test');
    expect(ref).toBeUndefined();
  });

  it('should return undefined for invalid prefix', () => {
    const ref = parseManifestATag('30078:pubkey123:other-app:test');
    expect(ref).toBeUndefined();
  });

  it('should return undefined for malformed a-tag', () => {
    const ref = parseManifestATag('invalid');
    expect(ref).toBeUndefined();
  });

  it('should handle a-tags with colons in d-tag', () => {
    const ref = parseManifestATag('30078:pubkey123:stufftr:namespace:manifest:v1');
    expect(ref).toEqual({
      pubkey: 'pubkey123',
      dTag: 'stufftr:namespace:manifest:v1',
    });
  });
});

describe('manifestToEvent', () => {
  const manifest: NostrPostManifest = {
    format: 2,
    id: 'restaurant-review-v1',
    version: '1.0.0',
    publishFormats: [{ id: 'default', label: 'Default', kinds: [1, 30078], default: true }],
    fields: [
      {
        id: 'review',
        type: 'string',
        uiPlugin: 'textarea',
        mapTo: [{ kind: 1, target: 'content' }],
      },
      {
        id: 'rating',
        type: 'number',
        uiPlugin: 'stars',
        input: { value: { schema: { minimum: 1, maximum: 5 } } },
        mapTo: [{ kind: 1, target: 'tag', tagName: 'r' }],
      },
    ],
    metadata: {
      name: 'Restaurant Review',
      description: 'A manifest for restaurant reviews',
      tags: ['food', 'reviews'],
    },
  };

  it('should create a valid NIP-78 event', () => {
    const event = manifestToEvent(manifest, 'testpubkey');

    expect(event.kind).toBe(30078);
    expect(event.pubkey).toBe('testpubkey');
    expect(event.tags).toContainEqual(['d', 'stufftr:restaurant-review-v1']);
    expect(event.tags).toContainEqual(['name', 'Restaurant Review']);
    expect(event.tags).toContainEqual(['t', 'food']);
    expect(event.tags).toContainEqual(['t', 'reviews']);
    expect(event.tags).toContainEqual(['t', 'stufftr']);
  });

  it('adds an alt tag (NIP-31) with the name and description', () => {
    expect(manifestToEvent(manifest).tags).toContainEqual([
      'alt',
      'Form for posts (stufftr manifest): Restaurant Review. A manifest for restaurant reviews',
    ]);
  });

  it('should serialize manifest to JSON content', () => {
    const event = manifestToEvent(manifest);
    const parsed = JSON.parse(event.content);

    expect(parsed).toEqual(manifest);
  });

  it('should work without pubkey', () => {
    const event = manifestToEvent(manifest);
    expect(event.pubkey).toBe('');
  });

  it('should work without metadata', () => {
    const minimalManifest: NostrPostManifest = {
      id: 'minimal',
      version: '1.0.0',
      publishFormats: [{ id: 'default', label: 'Default', kinds: [1], default: true }],
      fields: [
        {
          id: 'content',
          type: 'string',
          uiPlugin: 'textarea',
          mapTo: [{ kind: 1, target: 'content' }],
        },
      ],
    };

    const event = manifestToEvent(minimalManifest);
    expect(event.tags).toContainEqual(['d', 'stufftr:minimal']);
    expect(event.tags).toContainEqual(['t', 'stufftr']);
    expect(event.tags.find((t) => t[0] === 'name')).toBeUndefined();
  });

  const minimal: NostrPostManifest = {
    id: 'minimal',
    version: '1',
    fields: [
      {
        id: 'content',
        type: 'string',
        uiPlugin: 'textarea',
        mapTo: [{ kind: 1, target: 'content' }],
      },
    ],
  };

  it('carries the type label, not in its JSON (#651, #653)', () => {
    const event = manifestToEvent(minimal);
    expect(event.tags).toContainEqual(['L', 'stufftr.type']);
    expect(event.tags).toContainEqual(['l', 'manifest', 'stufftr.type']);
    // It doesn't clash with a post's label naming its manifest
    expect(manifestLabelOf(event.tags)).toBeUndefined();
    expect(event.content).not.toContain('stufftr.type');
    // Relays list it by the type label
    expect(MANIFEST_TYPE_FILTER).toEqual({
      kinds: [30078],
      '#L': ['stufftr.type'],
      '#l': ['manifest'],
    });
  });

  it('reads a manifest event without the type label', () => {
    const event = manifestToEvent(minimal);
    const bare = { ...event, tags: event.tags.filter((t) => t[0] !== 'L' && t[0] !== 'l') };
    expect(eventToManifest({ ...bare, created_at: 1 })?.manifest.id).toBe('minimal');
  });

  it('should include created_at timestamp', () => {
    const beforeTime = Math.floor(Date.now() / 1000);
    const event = manifestToEvent(manifest);
    const afterTime = Math.floor(Date.now() / 1000);

    expect(event.created_at).toBeGreaterThanOrEqual(beforeTime);
    expect(event.created_at).toBeLessThanOrEqual(afterTime);
  });
});

describe('eventToManifest', () => {
  const manifest: NostrPostManifest = {
    format: 2,
    id: 'test-manifest',
    version: '1.0.0',
    publishFormats: [{ id: 'default', label: 'Default', kinds: [1], default: true }],
    fields: [
      {
        id: 'content',
        type: 'string',
        uiPlugin: 'textarea',
        mapTo: [{ kind: 1, target: 'content' }],
      },
    ],
  };

  it('should parse a valid NIP-78 event', () => {
    const event = {
      kind: 30078,
      content: JSON.stringify(manifest),
      tags: [['d', 'stufftr:test-manifest']],
      pubkey: 'testpubkey',
      created_at: 1234567890,
      id: 'eventid123',
    };

    const stored = eventToManifest(event);

    expect(stored).toBeDefined();
    expect(stored?.manifest).toEqual(manifest);
    expect(stored?.pubkey).toBe('testpubkey');
    expect(stored?.createdAt).toBe(1234567890);
    expect(stored?.dTag).toBe('stufftr:test-manifest');
    expect(stored?.eventId).toBe('eventid123');
  });

  it('should return undefined for wrong kind', () => {
    const event = {
      kind: 1,
      content: JSON.stringify(manifest),
      tags: [['d', 'stufftr:test-manifest']],
      pubkey: 'testpubkey',
      created_at: 1234567890,
    };

    const stored = eventToManifest(event);
    expect(stored).toBeUndefined();
  });

  it('should return undefined for missing d-tag', () => {
    const event = {
      kind: 30078,
      content: JSON.stringify(manifest),
      tags: [],
      pubkey: 'testpubkey',
      created_at: 1234567890,
    };

    const stored = eventToManifest(event);
    expect(stored).toBeUndefined();
  });

  it('should return undefined for invalid d-tag prefix', () => {
    const event = {
      kind: 30078,
      content: JSON.stringify(manifest),
      tags: [['d', 'other-app:manifest']],
      pubkey: 'testpubkey',
      created_at: 1234567890,
    };

    const stored = eventToManifest(event);
    expect(stored).toBeUndefined();
  });

  it('should return undefined for invalid JSON content', () => {
    const event = {
      kind: 30078,
      content: 'not valid json',
      tags: [['d', 'stufftr:test']],
      pubkey: 'testpubkey',
      created_at: 1234567890,
    };

    const stored = eventToManifest(event);
    expect(stored).toBeUndefined();
  });

  it('should return undefined for malformed manifest', () => {
    const event = {
      kind: 30078,
      content: JSON.stringify({ invalid: 'manifest' }),
      tags: [['d', 'stufftr:test']],
      pubkey: 'testpubkey',
      created_at: 1234567890,
    };

    const stored = eventToManifest(event);
    expect(stored).toBeUndefined();
  });

  it('should work without event id', () => {
    const event = {
      kind: 30078,
      content: JSON.stringify(manifest),
      tags: [['d', 'stufftr:test-manifest']],
      pubkey: 'testpubkey',
      created_at: 1234567890,
    };

    const stored = eventToManifest(event);

    expect(stored).toBeDefined();
    expect(stored?.eventId).toBeUndefined();
  });
});

describe('manifestDeleteEvent', () => {
  it('should create a delete event', () => {
    const event = manifestDeleteEvent('test-manifest', 'testpubkey');

    expect(event.kind).toBe(30078);
    expect(event.pubkey).toBe('testpubkey');
    expect(event.content).toBe('');
    expect(event.tags).toContainEqual(['d', 'stufftr:test-manifest']);
  });

  it('should work without pubkey', () => {
    const event = manifestDeleteEvent('test-manifest');
    expect(event.pubkey).toBe('');
  });

  it('should have timestamp', () => {
    const beforeTime = Math.floor(Date.now() / 1000);
    const event = manifestDeleteEvent('test-manifest');
    const afterTime = Math.floor(Date.now() / 1000);

    expect(event.created_at).toBeGreaterThanOrEqual(beforeTime);
    expect(event.created_at).toBeLessThanOrEqual(afterTime);
  });
});

describe('Round-trip event/manifest conversion', () => {
  it('should survive round-trip conversion', () => {
    const originalManifest: NostrPostManifest = {
      format: 2,
      id: 'roundtrip-test',
      version: '2.0.0',
      publishFormats: [{ id: 'default', label: 'Default', kinds: [1, 30078], default: true }],
      fields: [
        {
          id: 'title',
          type: 'string',
          uiPlugin: 'text',
          mapTo: [{ kind: 1, target: 'content' }],
          required: true,
        },
        {
          id: 'rating',
          type: 'number',
          uiPlugin: 'stars',
          input: { value: { schema: { minimum: 1, maximum: 5 } } },
          mapTo: [{ kind: 1, target: 'tag', tagName: 'r' }],
        },
        {
          id: 'venue',
          type: 'geo[]',
          input: { value: { schema: { maxItems: 1 } } },
          uiPlugin: 'venue',
          mapTo: [{ kind: 30078, target: 'content', path: 'venue' }],
        },
      ],
      metadata: {
        name: 'Round Trip Test',
        description: 'Testing serialization',
        author: 'test@example.com',
        tags: ['test', 'roundtrip'],
      },
    };

    const event = manifestToEvent(originalManifest, 'testpubkey');
    const stored = eventToManifest({ ...event, id: 'test-event-id' });

    expect(stored).toBeDefined();
    expect(stored?.manifest).toEqual(originalManifest);
    expect(stored?.pubkey).toBe('testpubkey');
    expect(stored?.dTag).toBe('stufftr:roundtrip-test');
    expect(stored?.eventId).toBe('test-event-id');
  });
});

describe('manifest label helpers', () => {
  const address = `30078:${'a'.repeat(64)}:stufftr:beer-review-v1`;

  it('reads the label and the manifest address of an event', () => {
    const tags = [
      ['a', '30818:pk:bitcoin-beer'],
      ['a', address],
      ...manifestLabelTags('beer-review-v1'),
    ];
    expect(manifestLabelOf(tags)).toBe('beer-review-v1');
    expect(manifestATagOf(tags)).toBe(address);
  });

  it('knows an event uses a manifest by label or by address', () => {
    expect(eventUsesManifest(manifestLabelTags('beer-review-v1'), 'beer-review-v1')).toBe(true);
    expect(eventUsesManifest([['a', address]], 'beer-review-v1')).toBe(true);
    expect(eventUsesManifest([['a', address]], 'review-v1')).toBe(false);
    expect(eventUsesManifest([['l', 'beer-review-v1', 'other']], 'beer-review-v1')).toBe(false);
  });

  it('accepts a manifest found by label only when it fits the event', () => {
    const manifest = {
      id: 'beer-review-v1',
      version: '1',
      fields: [
        {
          id: 'text',
          type: 'string',
          uiPlugin: 'textarea',
          mapTo: [{ kind: 1, target: 'content' }],
        },
        {
          id: 'rating',
          type: 'number',
          uiPlugin: 'stars',
          input: { value: { schema: { minimum: 1, maximum: 5 } } },
          mapTo: [{ kind: 1, target: 'tag', tagName: 'rating' }],
        },
      ],
    } as NostrPostManifest;
    const event = (kind: number, tags: string[][]) => ({
      kind,
      tags: [...manifestLabelTags('x'), ...tags],
    });
    expect(manifestFitsEvent(manifest, event(1, [['rating', '4']]))).toBe(true);
    expect(manifestFitsEvent(manifest, event(1, []))).toBe(true);
    expect(manifestFitsEvent(manifest, event(1, [['price', '3']]))).toBe(false);
    expect(manifestFitsEvent(manifest, event(30023, [['rating', '4']]))).toBe(false);
  });
});

describe('the namespace from before the rename (#648)', () => {
  const legacy = `30078:${'a'.repeat(64)}:nostr-post:beer-review-v1`;

  it('writes the new namespace only', () => {
    const event = manifestToEvent({ id: 'x', version: '1', fields: [] }, 'pk');
    expect(event.tags).toContainEqual(['d', 'stufftr:x']);
    expect(event.tags).toContainEqual(['t', 'stufftr']);
    expect(JSON.stringify(event.tags)).not.toContain('nostr-post');
    expect(manifestLabelTags('x')).toEqual([
      ['L', 'stufftr'],
      ['l', 'x', 'stufftr'],
    ]);
  });

  it('reads old d-tags, addresses and labels', () => {
    expect(parseManifestDTag('nostr-post:beer-review-v1')).toBe('beer-review-v1');
    expect(parseManifestATag(legacy)?.dTag).toBe('nostr-post:beer-review-v1');
    expect(manifestATagOf([['a', legacy]])).toBe(legacy);
    expect(manifestLabelOf([['l', 'beer-review-v1', 'nostr-post']])).toBe('beer-review-v1');
    expect(eventUsesManifest([['a', legacy]], 'beer-review-v1')).toBe(true);
    const stored = eventToManifest({
      kind: 30078,
      content: JSON.stringify({ format: 2, id: 'old', version: '1', fields: [] }),
      tags: [['d', 'nostr-post:old']],
      pubkey: 'pk',
      created_at: 1,
    });
    expect(stored?.manifest.id).toBe('old');
  });
});
