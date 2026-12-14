import { describe, expect, it } from 'vitest';
import { eventAlt } from './alt';
import { ALT_MAX, altValue, generatedAlt } from './altDefault';
import type { NostrPostManifest, PostField } from './types';

const field = (f: Partial<PostField> & Pick<PostField, 'id'>): PostField => ({
  type: 'string',
  uiPlugin: 'text',
  mapTo: [{ kind: 30078, target: 'content', path: f.id }],
  ...f,
});

const manifest: NostrPostManifest = {
  id: 'venue-review',
  version: '1',
  metadata: { name: 'Venue review' },
  view: { order: ['rating'] },
  fields: [
    field({
      id: 'place',
      type: 'geo[]',
      input: { value: { schema: { maxItems: 1 } } },
      uiPlugin: 'venue',
      metadata: { label: 'Place' },
    }),
    field({ id: 'title', metadata: { label: 'Title' } }),
    field({ id: 'text', uiPlugin: 'markdown', metadata: { label: 'Text' } }),
    field({
      id: 'rating',
      type: 'number',
      uiPlugin: 'stars',
      input: { value: { schema: { type: 'number', maximum: 5 } } },
      metadata: { label: 'Rating' },
    }),
    field({
      id: 'style',
      type: 'enum',
      uiPlugin: 'select',
      input: { options: [{ value: 'ipa', label: 'IPA' }, 'lager'] },
      metadata: { label: 'Style' },
    }),
    field({ id: 'when', type: 'date', uiPlugin: 'date', metadata: { label: 'Date' } }),
    field({ id: 'photos', uiPlugin: 'media', input: { multiple: true } }),
    field({ id: 'secret', visibility: { view: 'hidden' } }),
  ],
};

describe('generated alt (#476)', () => {
  it('writes the name, the title, then the shown fields in view order', () => {
    const alt = generatedAlt(manifest, {
      title: 'Great pub',
      place: { geohash: 'u2fkb', lat: 50, lon: 14, name: 'U Fleků' },
      rating: 4,
      style: 'ipa',
      when: { start: '2026-12-13T19:00', tzid: 'Europe/Prague' },
      photos: ['https://example.com/a.jpg'],
      secret: 'x',
    });
    expect(alt).toBe(
      'Venue review: Great pub; Rating: 4/5; Place: U Fleků; Style: IPA; Date: 2026-12-13'
    );
  });

  it('takes the title from wikiConfig.titleTemplate', () => {
    const entity = { ...manifest, wikiConfig: { titleTemplate: '{title} ({style})' } };
    expect(generatedAlt(entity, { title: 'Bitcoin', style: 'lager', rating: 3 })).toBe(
      'Venue review: Bitcoin (lager); Rating: 3/5'
    );
  });

  it('leaves out bare geohashes, media and empty values', () => {
    expect(generatedAlt(manifest, { place: 'u2fkb', photos: ['a.jpg'], text: '' })).toBe(
      'Venue review'
    );
    expect(generatedAlt({ ...manifest, metadata: {} }, {})).toBeUndefined();
  });

  it('cuts values at 140 characters and the line at a whole field before 280', () => {
    const long = 'word '.repeat(60);
    expect(altValue(manifest.fields[2] as PostField, long)).toHaveLength(140);
    const alt = generatedAlt(manifest, {
      title: long,
      text: long,
      rating: 5,
    });
    expect(alt?.length).toBeLessThanOrEqual(ALT_MAX);
    expect(alt).toContain('Rating: 5/5');
    expect(alt).not.toContain('Text:');
  });

  it('joins lists with commas', () => {
    expect(altValue(field({ id: 'tags' }), ['a', 'b'])).toBe('a, b');
  });

  it('is the default of events without a template, never of kind 1', () => {
    expect(eventAlt(manifest, 30078, { rating: 2 })).toBe('Venue review; Rating: 2/5');
    expect(eventAlt(manifest, 1, { rating: 2 })).toBeUndefined();
  });
});
