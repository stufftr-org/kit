import { afterEach, describe, expect, it, vi } from 'vitest';
import { configureMap } from './mapConfig';
import { fetchOsmElement } from './osmElement';
import { googleMapsCidUrl, googleMapsPlaceUrl, osmElementOf } from './placeLinks';

afterEach(() => configureMap({ osmApiUrl: undefined }));

describe('fetchOsmElement (#766)', () => {
  const answer = (body: unknown, status = 200) =>
    vi.fn<typeof fetch>(async () => new Response(JSON.stringify(body), { status }));

  it('asks the configured server', async () => {
    configureMap({ osmApiUrl: 'https://osm.example/' });
    const fetchFn = answer({ elements: [{ type: 'node', id: 1, version: 2 }] });
    expect(await fetchOsmElement('node', 1, { fetchFn })).toEqual({
      type: 'node',
      id: 1,
      version: 2,
      tags: {},
    });
    expect(fetchFn.mock.calls[0]?.[0]).toBe('https://osm.example/api/0.6/node/1.json');
    expect(await fetchOsmElement('node', 1, { fetchFn: answer({}, 410) })).toBeNull();
  });

  it('gives up on a server that doesn’t answer', async () => {
    const fetchFn = vi.fn<typeof fetch>(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(new Error('gave up')));
        })
    );
    await expect(fetchOsmElement('node', 1, { fetchFn, timeoutMs: 5 })).rejects.toThrow('gave up');
  });
});

describe('place links (#766)', () => {
  it('reads an element’s id, the older form too', () => {
    expect(osmElementOf('osm:way:5')).toEqual({ type: 'way', id: '5' });
    expect(osmElementOf('osm:5')).toEqual({ type: 'node', id: '5' });
    expect(osmElementOf('gcid:5')).toBeUndefined();
  });

  it('encodes ids, which come from posts', () => {
    expect(googleMapsCidUrl('1&q=x')).toBe('https://maps.google.com/?cid=1%26q%3Dx');
    expect(googleMapsPlaceUrl('ChIJ&x', 'Bar & Co')).toBe(
      'https://www.google.com/maps/search/?api=1&query=Bar+%26+Co&query_place_id=ChIJ%26x'
    );
  });
});
