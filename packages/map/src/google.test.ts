import { describe, expect, it, vi } from 'vitest';
import { nearestGooglePlace, searchGooglePlaces } from './google';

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

describe('searchGooglePlaces', () => {
  it('asks Text Search with the key and a field mask, near a point', async () => {
    const fetchFn = answer([bar]);
    const found = await searchGooglePlaces('Blue Monkey Bar', 'KEY', {
      near: { lat: 10.8, lon: 106.7 },
      fetchFn,
    });
    expect(found).toEqual({
      success: true,
      data: [
        {
          id: 'ChIJbar',
          name: 'Blue Monkey Bar',
          address: '199M Nguyễn Văn Hưởng',
          lat: 10.8042,
          lon: 106.7376,
        },
      ],
    });
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://places.googleapis.com/v1/places:searchText');
    expect(init.headers).toMatchObject({
      'X-Goog-Api-Key': 'KEY',
      'X-Goog-FieldMask': 'places.id,places.displayName,places.formattedAddress,places.location',
    });
    expect(JSON.parse(String(init.body))).toMatchObject({
      textQuery: 'Blue Monkey Bar',
      locationBias: { circle: { center: { latitude: 10.8, longitude: 106.7 } } },
    });
  });

  it("fails with Google's message", async () => {
    const found = await searchGooglePlaces('x', 'BAD', { fetchFn: answer([], false) });
    expect(found.success).toBe(false);
    if (!found.success) expect(found.error.message).toBe('API key not valid');
  });
});

describe('nearestGooglePlace', () => {
  it('takes the nearest place within 300 m', () => {
    const far = { id: 'far', lat: 10.9, lon: 106.7376 };
    const near = { id: 'near', lat: 10.8043, lon: 106.7377 };
    expect(nearestGooglePlace([far, near], 10.8042, 106.7376)?.id).toBe('near');
    expect(nearestGooglePlace([far], 10.8042, 106.7376)).toBeUndefined();
  });
});
