import { describe, expect, it } from 'vitest';
import { altTemplate, eventAlt } from './alt';
import { coordinateEvents } from './coordinator';
import type { NostrPostManifest } from './types';

const manifest: NostrPostManifest = {
  id: 'review',
  version: '1',
  alt: { pattern: 'Review of {place}', mode: 'raw' },
  publishFormats: [
    { id: 'note', label: 'Note', kinds: [1], default: true },
    {
      id: 'data',
      label: 'Data',
      kinds: [30078],
      alt: { pattern: 'Review of {place}: {rating}/5', mode: 'raw' },
    },
    { id: 'page', label: 'Page', kinds: [30818] },
  ],
  fields: [
    {
      id: 'place',
      type: 'string',
      uiPlugin: 'text',
      mapTo: [
        { kind: 30078, target: 'content', path: 'place' },
        { kind: 30818, target: 'tag', tagName: 'title' },
        { kind: 1, target: 'content' },
      ],
    },
    {
      id: 'rating',
      type: 'number',
      uiPlugin: 'stars',
      mapTo: [{ kind: 30078, target: 'content', path: 'rating' }],
    },
  ],
};

describe('alt (NIP-31)', () => {
  it("takes the format's template for its kinds, else the manifest's", () => {
    expect(altTemplate(manifest, 30078)?.pattern).toBe('Review of {place}: {rating}/5');
    expect(altTemplate(manifest, 30818)?.pattern).toBe('Review of {place}');
    expect(eventAlt(manifest, 30078, { place: 'U Fleků', rating: 4 })).toBe(
      'Review of U Fleků: 4/5'
    );
  });

  it('gives kind 1 none, nor an empty text', () => {
    expect(eventAlt(manifest, 1, { place: 'U Fleků' })).toBeUndefined();
    expect(
      eventAlt({ ...manifest, alt: { pattern: '{missing}', mode: 'raw' } }, 30818, {})
    ).toBeUndefined();
  });

  it('writes values readably in text mode, leaving out a part whose fields are empty', () => {
    const text = {
      ...manifest,
      fields: manifest.fields.map((f) =>
        f.id === 'rating' ? { ...f, input: { value: { schema: { maximum: 5 } } } } : f
      ),
      alt: { pattern: 'Review: {place}; Rating: {rating}', mode: 'text' as const },
    };
    expect(eventAlt(text, 30818, { place: 'U Fleků', rating: 4 })).toBe(
      'Review: U Fleků; Rating: 4/5'
    );
    expect(eventAlt(text, 30818, { place: 'U Fleků' })).toBe('Review: U Fleků');
    // Raw: as stored, and an empty part stays
    expect(eventAlt({ ...text, alt: { ...text.alt, mode: 'raw' } }, 30818, { place: 'U' })).toBe(
      'Review: U; Rating:'
    );
  });

  it('is tagged on the events the coordinator makes', () => {
    const result = coordinateEvents(
      manifest,
      { place: 'U Fleků', rating: 4 },
      { selectedFormatId: 'data', pubkey: 'pk' }
    );
    expect(result.success).toBe(true);
    if (!result.success) return;
    const alt = result.data.events.map((e) => e.tags.find((t) => t[0] === 'alt')?.[1]);
    expect(alt).toEqual(['Review of U Fleků: 4/5']);
  });
});
