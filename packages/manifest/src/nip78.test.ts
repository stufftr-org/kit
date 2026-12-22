/**
 * Unit tests for NIP-78 utilities
 */
import { describe, expect, it } from 'vitest';
import {
  buildManifestATag,
  buildManifestDTag,
  eventUsesManifest,
  MANIFEST_D_TAG_PREFIX,
  manifestATagOf,
  manifestDeleteEvent,
  manifestFitsEvent,
  manifestLabelOf,
  manifestLabelTags,
  NIP78_KIND,
  parseManifestATag,
  parseManifestDTag,
} from './nip78';
import type { NostrPostManifest } from './types';

const PK = 'a'.repeat(64);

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
    const ref = parseManifestATag(`30078:${PK}:stufftr:restaurant-review-v1`);
    expect(ref).toEqual({
      pubkey: PK,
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

  it('refuses an address without a real pubkey (one strict parser, #705)', () => {
    expect(parseManifestATag('30078:pubkey123:stufftr:x')).toBeUndefined();
  });

  it('should handle a-tags with colons in d-tag', () => {
    const ref = parseManifestATag(`30078:${PK}:stufftr:namespace:manifest:v1`);
    expect(ref).toEqual({
      pubkey: PK,
      dTag: 'stufftr:namespace:manifest:v1',
    });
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
    expect(buildManifestDTag('x')).toBe('stufftr:x');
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
  });
});
