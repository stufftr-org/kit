import '@stufftr/list';
import '@stufftr/list/stub';
import '@stufftr/wiki';
import '@stufftr/plugin-date/stub';
import '@stufftr/plugin-geo/stub';
import '@stufftr/plugin-group/stub';
import '@stufftr/plugin-hashtag/stub';
import '@stufftr/plugin-identifier/stub';
import '@stufftr/plugin-links/stub';
import '@stufftr/plugin-markdown/stub';
import '@stufftr/plugin-media/stub';
import '@stufftr/plugin-payment/stub';
import '@stufftr/plugin-profile/stub';
import '@stufftr/plugin-qr/stub';
import '@stufftr/plugin-reference/stub';
import '@stufftr/plugin-stars/stub';
import '@stufftr/plugin-venue/stub';
import '@stufftr/plugin-wiki-entity/stub';
import { loadManifest } from '@stufftr/manifest/loader';
import { pluginIssues } from '@stufftr/manifest/loaderFields';
import { resolveManifest } from '@stufftr/manifest/manifest';
import { getManifestAvailableKinds } from '@stufftr/manifest/manifestMappings';
import { manifestContent } from '@stufftr/manifest/nip78';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import { schemaNumber } from '@stufftr/manifest/valueSchema';
import { getField } from '@stufftr/plugins/fields';
import { describe, expect, it } from 'vitest';
import { EXAMPLE_MANIFESTS } from '../../lib/examples';

/** An example with its `extends` parent (another example, by id) merged in, as apps see it */
const resolved = (manifest: NostrPostManifest): NostrPostManifest => {
  const parentId = typeof manifest.extends === 'string' ? manifest.extends : undefined;
  const parent = Object.values(EXAMPLE_MANIFESTS).find((m) => m.id === parentId);
  return parent ? resolveManifest(manifest, resolved(parent)) : manifest;
};

describe('EXAMPLE_MANIFESTS', () => {
  describe('simple manifest', () => {
    it('should have correct structure', () => {
      const manifest = EXAMPLE_MANIFESTS.simple;
      expect(manifest).toBeDefined();
      expect(manifest.id).toBe('kind1-simple-post');
      expect(manifest.version).toBe('1.0.0');
      expect(getManifestAvailableKinds(manifest)).toEqual([1]);
    });

    it('should have content, media, and tags fields', () => {
      const manifest = EXAMPLE_MANIFESTS.simple;
      expect(manifest.fields.length).toBeGreaterThanOrEqual(3);

      const contentField = manifest.fields.find((f) => f.id === 'content');
      expect(contentField).toBeDefined();
      expect(contentField?.type).toBe('string');

      const mediaField = manifest.fields.find((f) => f.uiPlugin === 'media' || f.id === 'media');
      expect(mediaField).toBeDefined();

      const tagsField = manifest.fields.find((f) => f.uiPlugin === 'hashtag' || f.id === 'tags');
      expect(tagsField).toBeDefined();
      expect(tagsField?.mapTo).toEqual([{ kind: 1, target: 'tag', tagName: 't' }]);
      expect(tagsField?.defaultValue).toEqual(['test', 'stufftr']);
    });
  });

  describe('geo-review manifest', () => {
    it('should have correct structure', () => {
      const manifest = EXAMPLE_MANIFESTS['geo-review'];
      expect(manifest).toBeDefined();
      expect(manifest.id).toBe('geo-review-v1');
    });

    it('should have location field with geo plugin', () => {
      const manifest = EXAMPLE_MANIFESTS['geo-review'];
      const locationField = manifest.fields.find((f) => f.id === 'location');
      expect(locationField).toBeDefined();
      expect(locationField?.type).toBe('geo');
      expect(locationField?.uiPlugin).toBe('geo');
      expect(locationField?.required).toBe(true);
      expect(locationField?.input?.precision).toBe(6);
    });

    it('should have photos field with media plugin', () => {
      const manifest = EXAMPLE_MANIFESTS['geo-review'];
      const photosField = manifest.fields.find((f) => f.id === 'photos');
      expect(photosField).toBeDefined();
      expect(photosField?.uiPlugin).toBe('media');
      expect(photosField && schemaNumber(photosField, 'maxItems')).toBe(5);
    });

    it('should have tags field with hashtag plugin', () => {
      const manifest = EXAMPLE_MANIFESTS['geo-review'];
      const tagsField = manifest.fields.find((f) => f.id === 'tags');
      expect(tagsField).toBeDefined();
      expect(tagsField?.uiPlugin).toBe('hashtag');
      expect(tagsField?.input?.suggestions).toBeDefined();
    });
  });

  describe('calendar-event manifest', () => {
    it("links the event's location to the venue's wiki page", () => {
      const manifest = EXAMPLE_MANIFESTS['calendar-event'];
      expect(manifest.id).toBe('calendar-event-venue-v1');
      const location = manifest.fields.find((f) => f.id === 'location');
      expect(location?.uiPlugin).toBe('venue');
      expect(location?.input?.wikiEntity).toBe('venue-entity-v1');
      expect(manifest.publishFormats?.map((f) => f.kinds)).toEqual([[31922], [31923]]);
    });
  });

  describe('venue-review manifest', () => {
    it('should have correct structure', () => {
      const manifest = EXAMPLE_MANIFESTS['venue-review'];
      expect(manifest).toBeDefined();
      expect(manifest.id).toBe('venue-review-v1');
    });

    it('should have venue field with venue plugin', () => {
      const manifest = EXAMPLE_MANIFESTS['venue-review'];
      const venueField = manifest.fields.find((f) => f.id === 'venue');
      expect(venueField).toBeDefined();
      expect(venueField?.type).toBe('geo[]');
      expect(venueField?.input?.value?.schema).toEqual({ maxItems: 1 });
      expect(venueField?.uiPlugin).toBe('venue');
      expect(venueField?.input?.providers).toEqual(['osm']);
    });
  });

  describe('All manifests validation', () => {
    it('should have unique ids', () => {
      const ids = Object.values(EXAMPLE_MANIFESTS).map((m) => m.id);
      const uniqueIds = new Set(ids);
      expect(ids.length).toBe(uniqueIds.size);
    });

    it('should have valid version strings', () => {
      for (const manifest of Object.values(EXAMPLE_MANIFESTS)) {
        expect(manifest.version).toMatch(/^\d+\.\d+\.\d+$/);
      }
    });

    it('should have at least one publish kind, unless it only runs publish hooks', () => {
      for (const manifest of Object.values(EXAMPLE_MANIFESTS)) {
        const formats = resolved(manifest).publishFormats ?? [];
        // A hooks-only format (`kinds: []`, e.g. save a place to lists) publishes no event
        if (formats.length > 0 && formats.every((f) => f.kinds.length === 0)) continue;
        expect(getManifestAvailableKinds(resolved(manifest)).length).toBeGreaterThan(0);
      }
    });

    it('should have at least one field', () => {
      for (const manifest of Object.values(EXAMPLE_MANIFESTS)) {
        expect(resolved(manifest).fields.length).toBeGreaterThan(0);
      }
    });

    it('should have unique field ids within each manifest', () => {
      for (const manifest of Object.values(EXAMPLE_MANIFESTS)) {
        const fieldIds = manifest.fields.map((f) => f.id);
        const uniqueFieldIds = new Set(fieldIds);
        expect(fieldIds.length).toBe(uniqueFieldIds.size);
      }
    });

    it('should have valid mapTo configuration for all fields', () => {
      const fields = Object.values(EXAMPLE_MANIFESTS).flatMap((manifest) => manifest.fields);
      for (const field of fields) expect(field.mapTo).toBeDefined();

      const targets = fields.flatMap((field) => field.mapTo);
      for (const target of targets) {
        expect(target.kind).toBeTypeOf('number');
        expect(['content', 'tag', 'table']).toContain(target.target);
      }
      // The Djot `table` target only exists on NIP-54 wiki events.
      for (const target of targets.filter((t) => t.target === 'table')) {
        expect(target.kind).toBe(30818);
      }
    });
  });
});

describe('beer venue manifest', () => {
  it('inherits the venue page and adds the beer sections', () => {
    const beerVenue = EXAMPLE_MANIFESTS['wiki-beer-venue-entity'] as NostrPostManifest;
    const resolvedVenue = resolved(beerVenue) as unknown as {
      wikiConfig: { dTagTemplate: string };
      sections: { label: string }[];
    };
    expect(resolvedVenue.wikiConfig.dTagTemplate).toBe('{name}-{city}-(venue)');
    expect(resolvedVenue.view?.sections?.map((section) => section.label)).toEqual([
      'Photos and videos',
      'Reviews',
      'Upcoming events',
      'Beer reviews',
      'Taproom of',
    ]);
    const venue = EXAMPLE_MANIFESTS['wiki-venue-entity'] as NostrPostManifest;
    expect(venue.view?.sections?.map((section) => section.label)).toEqual([
      'Photos and videos',
      'Reviews',
      'Upcoming events',
    ]);
  });
});

describe('examples and their field plugins', () => {
  it.each(Object.entries(EXAMPLE_MANIFESTS))("%s: each field's plugin takes its type", (_, m) => {
    expect(pluginIssues(resolved(m), getField)).toEqual([]);
  });

  it.each(Object.entries(EXAMPLE_MANIFESTS))('%s: loads as published, without issues', (_, m) => {
    const published = JSON.parse(JSON.stringify(manifestContent(m)));
    // References by bare id are allowed, with a warning (#651): the examples name each other so
    const issues = loadManifest(published).issues;
    expect(issues.filter((i) => i.code !== 'bare-ref')).toEqual([]);
    expect(issues.every((i) => i.severity === 'warning')).toBe(true);
  });
});
