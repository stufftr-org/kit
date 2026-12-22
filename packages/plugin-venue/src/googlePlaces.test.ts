import { describe, expect, it, vi } from 'vitest';
import { googlePlaceIdForVenue, lookUpShortLink, placeLink } from './googlePlaces';

const answer = (places: unknown[], ok = true) =>
  vi.fn(
    async () =>
      ({
        ok,
        status: ok ? 200 : 403,
        json: async () => (ok ? { places } : { error: { message: 'API key not valid' } }),
      }) as unknown as Response
  );

const bar = {
  id: 'ChIJbar',
  displayName: { text: 'Blue Monkey Bar' },
  formattedAddress: '199M Nguyễn Văn Hưởng',
  location: { latitude: 10.8042, longitude: 106.7376 },
};

describe('lookUpShortLink', () => {
  const link = { short: true, name: 'Blue Monkey Bar', address: '199M Nguyễn Văn Hưởng' };

  it('needs a name, then the key (asked only then)', async () => {
    const getKey = vi.fn(async () => 'KEY');
    expect(await lookUpShortLink({ short: true }, { getKey })).toEqual({ status: 'needs-name' });
    expect(getKey).not.toHaveBeenCalled();
    expect(await lookUpShortLink(link, { getKey: async () => undefined })).toEqual({
      status: 'no-key',
    });
  });

  it("searches the share text's name and address", async () => {
    const fetchFn = answer([bar]);
    const found = await lookUpShortLink(link, { getKey: async () => 'KEY', fetchFn });
    expect(found.status).toBe('found');
    const [, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(String(init.body)).textQuery).toBe('Blue Monkey Bar, 199M Nguyễn Văn Hưởng');
    expect(await lookUpShortLink(link, { getKey: async () => 'KEY', fetchFn: answer([]) })).toEqual(
      {
        status: 'not-found',
      }
    );
  });

  it("keeps the author's name and Google's id; Google's point only to search", () => {
    const place = { id: 'ChIJbar', name: 'Blue Monkey Bar Saigon (Google)', lat: 10.8, lon: 106.7 };
    expect(placeLink(link, place)).toEqual({
      name: 'Blue Monkey Bar',
      lat: 10.8,
      lon: 106.7,
      placeId: 'ChIJbar',
    });
  });
});

describe('a venue from OpenStreetMap', () => {
  it('gets its place id by name and address near its point', async () => {
    const fetchFn = answer([bar]);
    const venue = {
      geohash: 'w3gvk',
      lat: 10.8041,
      lon: 106.7375,
      name: 'Blue Monkey Bar, Nguyễn Văn Hưởng, Thủ Đức',
      address: { street: 'Nguyễn Văn Hưởng', houseNumber: '199M', city: 'Thủ Đức' },
    };
    expect(await googlePlaceIdForVenue(venue, { getKey: async () => 'KEY', fetchFn })).toBe(
      'ChIJbar'
    );
    const [, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(String(init.body)).textQuery).toBe(
      'Blue Monkey Bar, Nguyễn Văn Hưởng 199M, Thủ Đức'
    );
    expect(await googlePlaceIdForVenue(venue, { getKey: async () => undefined, fetchFn })).toBe(
      undefined
    );
  });
});
