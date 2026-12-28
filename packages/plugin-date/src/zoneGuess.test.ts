import { encodeGeohash } from '@stufftr/core/helpers/geohash';
import { describe, expect, it } from 'vitest';
import { guessTimeZone, guessTimeZoneOfTags, placeZoneOffer, zonePlaceOfTags } from './zoneGuess';

describe('guessTimeZone', () => {
  it('gives a one-zone country its zone', () => {
    expect(guessTimeZone({ country: 'de' })).toBe('Europe/Berlin');
    expect(guessTimeZone({ country: 'TH' })).toBe('Asia/Bangkok');
  });

  it("picks the nearest of a country's zones by the point", () => {
    expect(guessTimeZone({ country: 'US', lat: 37.77, lon: -122.42 })).toBe('America/Los_Angeles');
    expect(guessTimeZone({ country: 'US', lat: 40.71, lon: -74.0 })).toBe('America/New_York');
  });

  it("can't tell a country of several zones without a point", () => {
    expect(guessTimeZone({ country: 'US' })).toBeUndefined();
  });

  it('uses the nearest zone city without a country, not when far from all', () => {
    expect(guessTimeZone({ lat: 52.5, lon: 13.4 })).toBe('Europe/Berlin');
    expect(guessTimeZone({ lat: -48, lon: -130 })).toBeUndefined();
    expect(guessTimeZone({})).toBeUndefined();
  });
});

describe('zonePlaceOfTags', () => {
  it("reads the country and the most precise geohash's point", () => {
    const tags = [
      ['g', 'u33'],
      ['g', encodeGeohash(52.4979, 13.4417, 7)],
      ['i', 'iso3166:DE-BE'],
    ];
    const place = zonePlaceOfTags(tags);
    expect(place.country).toBe('DE');
    expect(place.lat).toBeCloseTo(52.498, 2);
    expect(guessTimeZoneOfTags(tags)).toBe('Europe/Berlin');
  });

  it('ignores geohashes too coarse to guess from', () => {
    expect(zonePlaceOfTags([['g', 'u3']])).toEqual({});
  });
});

describe('placeZoneOffer (#746)', () => {
  const prague = { countryCode: 'CZ', geohash: 'u2fkbn' };

  it("offers the place's zone for the times as written, and for the same moment", () => {
    const value = { start: '2027-05-01T18:00', end: '2027-05-01T23:30', tzid: 'UTC' };
    expect(placeZoneOffer(value, prague)).toEqual({
      tzid: 'Europe/Prague',
      sameClock: { ...value, tzid: 'Europe/Prague' },
      sameMoment: { start: '2027-05-01T20:00', end: '2027-05-02T01:30', tzid: 'Europe/Prague' },
    });
  });

  it('has one reading when both zones keep the same clock', () => {
    const value = { start: '2027-05-01T18:00', tzid: 'Europe/Berlin' };
    expect(placeZoneOffer(value, [prague])).toEqual({
      tzid: 'Europe/Prague',
      sameClock: { ...value, tzid: 'Europe/Prague' },
    });
  });

  it('offers nothing in that zone already, for a day, or without a place that tells', () => {
    const timed = { start: '2027-05-01T18:00', tzid: 'UTC' };
    expect(placeZoneOffer({ ...timed, tzid: 'Europe/Prague' }, prague)).toBeUndefined();
    expect(placeZoneOffer({ start: '2027-05-01' }, prague)).toBeUndefined();
    expect(placeZoneOffer(undefined, prague)).toBeUndefined();
    expect(placeZoneOffer(timed, undefined)).toBeUndefined();
    expect(placeZoneOffer(timed, { countryCode: 'US' })).toBeUndefined();
  });
});
