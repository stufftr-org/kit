import { describe, expect, it } from 'vitest';
import { venuePageOf, withVenuePage } from '../../lib/venuePageAction';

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
