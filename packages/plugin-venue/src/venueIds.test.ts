import { decodeGeohash } from '@stufftr/core/helpers/geohash';
import { getField, loadFieldOfId } from '@stufftr/plugins/fields';
import { describe, expect, it } from 'vitest';
import { venueIds } from './venueIds';
import './stub';

describe('the ids of venues (ADR-0031)', () => {
  const at = { lat: 48.14816, lon: 17.10674, geohash: 'u2s1xy' };

  it('keeps a venue by its OpenStreetMap id, else its Google id, else its point', () => {
    expect(venueIds.of?.({ ...at, osmType: 'node', osmId: '80937', googleCid: '1234' })).toEqual({
      id: 'osm:node:80937',
      url: 'https://www.openstreetmap.org/node/80937',
      others: [{ id: 'gcid:1234', url: 'https://maps.google.com/?cid=1234' }],
    });
    expect(venueIds.of?.({ googleCid: '1234' })).toEqual({
      id: 'gcid:1234',
      url: 'https://maps.google.com/?cid=1234',
    });
    const point = venueIds.of?.(at);
    expect(point?.id).toMatch(/^geo:u2s1.{5}$/);
    expect(point?.url).toContain('https://www.openstreetmap.org/?mlat=48.14');
  });

  it('has none for an area: a short geohash read back from a post', () => {
    expect(venueIds.of?.({ geohash: 'u2s1xy', ...decodeGeohash('u2s1xy') })).toBeUndefined();
  });

  it('describes an id by its own link, never the one beside it, which only gives a name', async () => {
    const url = 'https://www.google.com/maps/search/?api=1&query=Fuga&query_place_id=OTHER';
    const known = (await venueIds.describe?.([{ id: 'gplace:ChIJ1', url }]))?.get('gplace:ChIJ1');
    expect(known?.title).toBe('Fuga');
    expect(known?.url).toContain('query_place_id=ChIJ1');
    const unnamed = await venueIds.describe?.([{ id: 'gcid:9' }]);
    expect(unnamed?.get('gcid:9')?.title).toBe('Place on Google Maps');
  });

  it('is found by its stub, for a list that holds only the id', async () => {
    expect(getField('venue')?.ids?.schemes).toContain('osm');
    expect(await loadFieldOfId('isbn:1')).toBeUndefined();
  });
});
