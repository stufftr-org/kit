import { loadManifest } from '@stufftr/manifest/loader';
import { describe, expect, it } from 'vitest';
import './listPart';

describe('lists as part of the format', () => {
  it("checks lists and listType, as presentation: they don't change a post's events", () => {
    const base = { format: 2, id: 'venue', version: '1', fields: [] };
    expect(loadManifest({ ...base, lists: [{ id: 'visited', label: 'Visited' }] }).issues).toEqual(
      []
    );
    expect(loadManifest({ ...base, lists: [{ label: 'Visited' }], listType: '' }).issues).toEqual([
      expect.objectContaining({ severity: 'presentation', code: 'part' }),
      expect.objectContaining({ severity: 'presentation', code: 'part' }),
    ]);
  });
});
