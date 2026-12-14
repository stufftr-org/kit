import { describe, expect, it } from 'vitest';
import { EXAMPLE_MANIFESTS } from '../../lib/examples';
import { venuePageActions, venuePageOf, withVenuePage } from '../../lib/venuePageAction';

describe('a venue field’s page as a declared action (#598)', () => {
  it('declares, changes and removes create-venue-page for the field', () => {
    const declared = withVenuePage([], 'at', { declared: true, default: true, required: false });
    expect(declared).toEqual([
      {
        id: 'at-page',
        action: 'create-venue-page',
        trigger: 'beforePublish',
        input: { field: 'at' },
      },
    ]);
    const required = withVenuePage(declared, 'at', {
      declared: true,
      default: false,
      required: true,
    });
    expect(required[0]?.input).toEqual({ field: 'at', default: false, required: true });
    expect(venuePageOf(required, 'at')).toEqual({ declared: true, default: false, required: true });
    expect(venuePageOf(required, 'other').declared).toBe(false);
    expect(
      withVenuePage(required, 'at', { declared: false, default: true, required: false })
    ).toEqual([]);
  });
});

describe("the examples' venue pages (#668)", () => {
  it('declares unticked pages for the fields', () => {
    expect(venuePageActions('a', 'b').map((a) => a.input)).toEqual([
      { field: 'a', default: false },
      { field: 'b', default: false },
    ]);
  });

  it('declares create-venue-page for every venue field with a page', () => {
    for (const manifest of Object.values(EXAMPLE_MANIFESTS)) {
      for (const field of manifest.fields) {
        if (field.uiPlugin !== 'venue' || !field.input?.wikiEntity) continue;
        expect(
          venuePageOf(manifest.actions ?? [], field.id).declared,
          `${manifest.id} ${field.id}`
        ).toBe(true);
      }
    }
  });
});
