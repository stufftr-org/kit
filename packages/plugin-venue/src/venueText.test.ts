import type { PostField } from '@stufftr/plugins/types';
import { describe, expect, it } from 'vitest';
import type { VenueData } from './core';
import { venueOfText, venueText } from './venueText';

const field = { id: 'location', type: 'geo[]', uiPlugin: 'venue', mapTo: [] } as PostField;
const fuga: VenueData = {
  geohash: 'u2s1xyz',
  lat: 48.1,
  lon: 17.1,
  name: 'Fuga, Bratislava',
  osmType: 'way',
  osmId: '7',
  countryCode: 'SK',
};

describe('a venue as text (ADR-0030)', () => {
  it('writes its name with its links, and reads them back', () => {
    const wikiEntity = { pubkey: 'a'.repeat(64), dTag: 'fuga-venue' };
    const text = venueText({ ...fuga, wikiEntity }, field);
    expect(text).toMatch(
      /^Fuga, Bratislava \(https:\/\/www\.openstreetmap\.org\/way\/7, geo:u2s1xyz, iso3166:SK, nostr:naddr1\w+\)$/
    );
    const { lat: _, lon: __, ...same } = fuga;
    expect(venueOfText(text, field)).toMatchObject({ ...same, wikiEntity });
  });

  it('a point without a name, and a name without a point', () => {
    expect(venueText({ geohash: 'u2s1', lat: 48, lon: 17 }, field)).toBe('geo:u2s1');
    expect(venueOfText('geo:u2s1', field)).toMatchObject({ geohash: 'u2s1' });
    expect(venueOfText('Fuga', field)).toMatchObject({ geohash: '', name: 'Fuga' });
    expect(venueOfText('', field)).toBeUndefined();
  });
});
