/**
 * E2E tests for plugin integration with coordinator
 */

import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { coordinateEvents } from '../../packages/manifest/src/coordinator';
import type { FormData, NostrPostManifest, PostField } from '../../packages/manifest/src/types';
import { datePlugin } from '../../packages/plugin-date/src/core';
import { encodeGeohash, geoPlugin } from '../../packages/plugin-geo/src/core';
import {
  hashtagActions,
  hashtagPlugin,
  normalizeTag,
} from '../../packages/plugin-hashtag/src/core';
import { registerAction } from '../../packages/plugins/src/actions';
import { prepareFormData } from '../../packages/plugins/src/attached';
import { checkResult } from '../../packages/plugins/src/checks';
import { generateMockKeypair, MockNostrRelay, mockSignEvent } from '../helpers/mock-relay';

// The hashtag field reads #tags from the text through its field action (#598)
const undo = hashtagActions.map((action) => registerAction(action));
afterAll(() => {
  for (const fn of undo) fn();
});

describe('E2E: Plugin Integration', () => {
  let relay: MockNostrRelay;
  let keypair: { pubkey: string; privkey: string };

  beforeEach(() => {
    relay = new MockNostrRelay();
    keypair = generateMockKeypair();
  });

  it('should validate hashtag plugin data before publishing', () => {
    const manifest: NostrPostManifest = {
      id: 'hashtag-post',
      version: '1.0.0',
      publishFormats: [{ id: 'default', label: 'Default', kinds: [1], default: true }],
      fields: [
        {
          id: 'content',
          type: 'string',
          uiPlugin: 'textarea',
          mapTo: [{ kind: 1, target: 'content' }],
        },
        {
          id: 'hashtags',
          type: 'string[]',
          uiPlugin: 'hashtag',
          input: { value: { schema: { maxItems: 5 } } },
          mapTo: [{ kind: 1, target: 'tag', tagName: 't' }],
        },
      ],
    };

    // Valid data
    const validData: FormData = {
      content: 'Test post',
      hashtags: ['nostr', 'bitcoin', 'web3'],
    };

    const result1 = coordinateEvents(manifest, validData, {
      pubkey: keypair.pubkey,
    });
    expect(result1.success).toBe(true);

    // Invalid data - too many tags
    const invalidData: FormData = {
      content: 'Test post',
      hashtags: ['tag1', 'tag2', 'tag3', 'tag4', 'tag5', 'tag6'],
    };

    const result2 = coordinateEvents(manifest, invalidData, {
      pubkey: keypair.pubkey,
    });
    // The limit is in the field's value schema (`maxItems`), which the coordinator checks
    expect(result2.success).toBe(false);

    // And the plugin's validate function reads it from the schema too
    const pluginValidation = checkResult(
      hashtagPlugin,
      invalidData.hashtags,
      manifest.fields[1] as never
    );
    expect(pluginValidation.success).toBe(false);
  });

  it('should normalize hashtags before publishing', () => {
    const manifest: NostrPostManifest = {
      id: 'hashtag-normalize',
      version: '1.0.0',
      publishFormats: [{ id: 'default', label: 'Default', kinds: [1], default: true }],
      fields: [
        {
          id: 'content',
          type: 'string',
          uiPlugin: 'textarea',
          mapTo: [{ kind: 1, target: 'content' }],
        },
        {
          id: 'hashtags',
          type: 'string[]',
          uiPlugin: 'hashtag',
          mapTo: [{ kind: 1, target: 'tag', tagName: 't' }],
        },
      ],
    };

    // Use custom tag serializer to normalize
    const formData: FormData = {
      content: 'Test post',
      hashtags: ['NoStr', '#Bitcoin', 'WEB-3'],
    };

    const result = coordinateEvents(manifest, formData, {
      pubkey: keypair.pubkey,
      tagSerializer: (value: unknown) => {
        if (typeof value === 'string') {
          return normalizeTag(value);
        }
        return undefined;
      },
    });

    expect(result.success).toBe(true);
    if (!result.success) return;

    const event = result.data.events[0];
    expect(event.tags).toContainEqual(['t', 'nostr']);
    expect(event.tags).toContainEqual(['t', 'bitcoin']);
    expect(event.tags).toContainEqual(['t', 'web-3']);
  });

  it('should encode coordinates to geohash using geo plugin', () => {
    const manifest: NostrPostManifest = {
      id: 'geo-post',
      version: '1.0.0',
      publishFormats: [{ id: 'default', label: 'Default', kinds: [1], default: true }],
      fields: [
        {
          id: 'content',
          type: 'string',
          uiPlugin: 'textarea',
          mapTo: [{ kind: 1, target: 'content' }],
        },
        {
          id: 'location',
          type: 'geo',
          uiPlugin: 'geo',
          mapTo: [{ kind: 1, target: 'tag', tagName: 'g' }],
        },
      ],
    };

    // Encode coordinates before submitting
    const lat = 37.7749;
    const lon = -122.4194;
    const geohash = encodeGeohash(lat, lon, 6);

    const formData: FormData = {
      content: 'Posting from San Francisco',
      location: geohash,
    };

    const result = coordinateEvents(manifest, formData, {
      pubkey: keypair.pubkey,
    });

    expect(result.success).toBe(true);
    if (!result.success) return;

    // Validate the geohash
    const field = manifest.fields.find((f) => f.id === 'location');
    expect(field).toBeDefined();
    if (!field) return;
    const validation = checkResult(geoPlugin, geohash, field);
    expect(validation.success).toBe(true);

    const event = result.data.events[0];
    // Should have multiple g tags for NIP-52 prefix queries
    const gTags = event.tags.filter((t) => t[0] === 'g');
    expect(gTags.length).toBeGreaterThan(1);
  });

  it('should create complex multi-plugin post', async () => {
    const manifest: NostrPostManifest = {
      id: 'complex-post',
      version: '1.0.0',
      publishFormats: [{ id: 'default', label: 'Default', kinds: [1, 30078], default: true }],
      fields: [
        {
          id: 'review',
          type: 'string',
          uiPlugin: 'markdown',
          mapTo: [{ kind: 1, target: 'content' }],
          required: true,
        },
        {
          id: 'hashtags',
          type: 'string[]',
          uiPlugin: 'hashtag',
          mapTo: [{ kind: 1, target: 'tag', tagName: 't' }],
        },
        {
          id: 'rating',
          type: 'number',
          uiPlugin: 'stars',
          input: { value: { schema: { minimum: 1, maximum: 5 } } },
          mapTo: [{ kind: 1, target: 'tag', tagName: 'r' }],
          required: true,
        },
        {
          id: 'venue',
          type: 'geo',
          uiPlugin: 'venue',
          // Like real venue fields: a g tag on the note for location queries, and the structured data
          mapBehavior: 'all-active',
          mapTo: [
            { kind: 1, target: 'tag', tagName: 'g' },
            { kind: 30078, target: 'content', path: 'venue.location' },
          ],
        },
        {
          id: 'venueName',
          type: 'string',
          uiPlugin: 'text',
          mapTo: [{ kind: 30078, target: 'content', path: 'venue.name' }],
        },
      ],
    };

    const formData: FormData = {
      review: '# Amazing Restaurant\n\nThe food was incredible!',
      hashtags: ['food', 'restaurant', 'sanfrancisco'],
      rating: 5,
      venue: encodeGeohash(37.7749, -122.4194, 6),
      venueName: 'The Golden Gate Bistro',
    };

    const result = coordinateEvents(manifest, formData, {
      pubkey: keypair.pubkey,
      dTag: 'restaurant-review-001',
      tagSerializer: (value: unknown) => {
        if (typeof value === 'string') {
          return normalizeTag(value);
        }
        return undefined;
      },
    });

    expect(result.success).toBe(true);
    if (!result.success) return;

    expect(result.data.events).toHaveLength(2);

    // Publish both events
    for (const event of result.data.events) {
      const signed = mockSignEvent(event, keypair.privkey);
      await relay.publish(signed);
    }

    // Query Kind 1 - review text
    const kind1Events = await relay.query([{ kinds: [1], authors: [keypair.pubkey] }]);

    expect(kind1Events).toHaveLength(1);
    expect(kind1Events[0].content).toContain('Amazing Restaurant');
    expect(kind1Events[0].tags).toContainEqual(['r', '5']);
    expect(kind1Events[0].tags).toContainEqual(['t', 'food']);

    // Query Kind 30078 - structured venue data
    const kind30078Events = await relay.query([{ kinds: [30078], authors: [keypair.pubkey] }]);

    expect(kind30078Events).toHaveLength(1);
    const venueData = JSON.parse(kind30078Events[0].content);
    expect(venueData.venue.name).toBe('The Golden Gate Bistro');
    expect(venueData.venue.location).toMatch(/^[0-9bcdefghjkmnpqrstuvwxyz]+$/);

    // Query by hashtag
    const foodPosts = await relay.query([{ kinds: [1], '#t': ['food'] }]);
    expect(foodPosts).toHaveLength(1);

    // Query by location prefix
    const locationPosts = await relay.query([
      { kinds: [1], '#g': [formData.venue.substring(0, 4)] },
    ]);
    expect(locationPosts).toHaveLength(1);
  });

  it('should auto-extract hashtags from content via a hashtag field attached to it', async () => {
    const manifest: NostrPostManifest = {
      id: 'auto-extract-test',
      version: '1.0.0',
      publishFormats: [{ id: 'default', label: 'Default', kinds: [1], default: true }],
      fields: [
        {
          id: 'content',
          type: 'string',
          uiPlugin: 'textarea',
          mapTo: [{ kind: 1, target: 'content' }],
        },
        {
          id: 'tags',
          type: 'string[]',
          uiPlugin: 'hashtag',
          // The composer runs the hashtag field action, which reads #tags from this field
          attachTo: 'content',
          mapTo: [{ kind: 1, target: 'tag', tagName: 't' }],
        },
      ],
    };

    const formData = prepareFormData(manifest, {
      content: 'Testing #nostr and #bitcoin integration! #web3',
    });

    const result = coordinateEvents(manifest, formData, {
      pubkey: keypair.pubkey,
    });

    expect(result.success).toBe(true);
    if (!result.success) return;

    const event = result.data.events[0];
    const signed = mockSignEvent(event, keypair.privkey);
    await relay.publish(signed);

    // Auto-extracted tags should be present
    expect(event.tags).toContainEqual(['t', 'nostr']);
    expect(event.tags).toContainEqual(['t', 'bitcoin']);
    expect(event.tags).toContainEqual(['t', 'web3']);

    // Should be queryable by hashtags
    const events = await relay.query([{ kinds: [1], '#t': ['nostr'] }]);
    expect(events).toHaveLength(1);
  });

  it('should handle plugin serialize/deserialize round-trip', () => {
    // Test hashtag plugin
    const hashtags = ['nostr', 'bitcoin', 'web3'];
    const serialized = hashtagPlugin.serializeValue(hashtags);
    const deserialized = hashtagPlugin.deserializeValue(serialized as string);
    expect(deserialized).toEqual(hashtags);

    // Test geo plugin
    const geohash = 'u09tvw';
    const geoSerialized = geoPlugin.serializeValue(geohash);
    const geoDeserialized = geoPlugin.deserializeValue(geoSerialized);
    expect(geoDeserialized).toBe(geohash);
  });

  it('should format plugin values for display', () => {
    // Test hashtag formatting
    const hashtags = ['nostr', 'bitcoin'];
    const formatted = hashtagPlugin.formatValue(hashtags);
    expect(formatted).toBe('#nostr #bitcoin');

    // Test geo formatting
    const geohash = 'u09tvw';
    const geoFormatted = geoPlugin.formatValue(geohash);
    expect(geoFormatted).toContain('📍');
    expect(geoFormatted).toMatch(/\d+\.\d+, -?\d+\.\d+/);
  });

  it('should publish a calendar event as all-day or timed, by publish format', () => {
    const manifest: NostrPostManifest = {
      id: 'calendar-event',
      version: '1.0.0',
      publishFormats: [
        { id: 'all-day', label: 'All-day', kinds: [31922], default: true, userSelectable: true },
        { id: 'timed', label: 'Timed', kinds: [31923], userSelectable: true },
      ],
      fields: [
        {
          id: 'title',
          type: 'string',
          uiPlugin: 'text',
          mapTo: [
            { kind: 31922, target: 'tag', tagName: 'title' },
            { kind: 31923, target: 'tag', tagName: 'title' },
          ],
        },
        {
          id: 'when',
          type: 'date',
          uiPlugin: 'date',
          required: true,
          mapTo: [
            { kind: 31922, target: 'tag', tagName: 'start' },
            { kind: 31923, target: 'tag', tagName: 'start' },
          ],
        },
      ],
    };
    const formData: FormData = {
      title: 'Meetup',
      when: { start: '2026-10-21T19:00', end: '2026-10-21T21:00', tzid: 'Europe/Prague' },
    };
    const config = {
      pubkey: keypair.pubkey,
      dTag: 'meetup',
      tagSerializer: (value: unknown, field: PostField) =>
        field.uiPlugin === 'date' ? datePlugin.serializeValue?.(value, field) : undefined,
      extraTagsFn: (value: unknown, field: PostField) =>
        field.uiPlugin === 'date' ? datePlugin.extraTags?.(value, field) : undefined,
    };
    const dayTag = String(Date.UTC(2026, 9, 21) / 86400000);

    const allDay = coordinateEvents(manifest, formData, config);
    expect(allDay.success).toBe(true);
    if (!allDay.success) return;
    expect(allDay.data.events).toHaveLength(1);
    expect(allDay.data.events[0]?.kind).toBe(31922);
    expect(allDay.data.events[0]?.tags).toEqual(
      expect.arrayContaining([
        ['d', 'meetup'],
        ['title', 'Meetup'],
        ['start', '2026-10-21'],
        ['end', '2026-10-22'],
        ['D', dayTag],
      ])
    );

    const timed = coordinateEvents(manifest, formData, { ...config, selectedFormatId: 'timed' });
    expect(timed.success).toBe(true);
    if (!timed.success) return;
    expect(timed.data.events[0]?.kind).toBe(31923);
    expect(timed.data.events[0]?.tags).toEqual(
      expect.arrayContaining([
        ['start', String(Date.UTC(2026, 9, 21, 17) / 1000)],
        ['end', String(Date.UTC(2026, 9, 21, 19) / 1000)],
        ['start_tzid', 'Europe/Prague'],
        ['D', dayTag],
      ])
    );

    const missing = coordinateEvents(manifest, { title: 'Meetup', when: { start: '' } }, config);
    expect(missing.success).toBe(false);
  });
});
