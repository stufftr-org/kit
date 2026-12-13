import { describe, expect, it } from 'vitest';
import { altTemplate, eventAlt } from './alt';
import { coordinateEvents } from './coordinator';
import type { NostrPostManifest } from './types';

const manifest: NostrPostManifest = {
  id: 'review',
  version: '1',
  alt: 'Review of {place}',
  publishFormats: [
    { id: 'note', label: 'Note', kinds: [1], default: true },
    { id: 'data', label: 'Data', kinds: [30078], alt: 'Review of {place}: {rating}/5' },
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
    expect(altTemplate(manifest, 30078)).toBe('Review of {place}: {rating}/5');
    expect(altTemplate(manifest, 30818)).toBe('Review of {place}');
    expect(eventAlt(manifest, 30078, { place: 'U Fleků', rating: 4 })).toBe(
      'Review of U Fleků: 4/5'
    );
  });

  it('gives kind 1 none, nor an empty text', () => {
    expect(eventAlt(manifest, 1, { place: 'U Fleků' })).toBeUndefined();
    expect(eventAlt({ ...manifest, alt: '{missing}' }, 30818, {})).toBeUndefined();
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
