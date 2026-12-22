import { describe, expect, it } from 'vitest';
import { recordsOf, recordToItem } from './listSource';
import { googleLink, type MapItem, mergeItems, osmLink, venueOf, webLink } from './mapItem';
import { findLinked, linkFromParams, paramsForView } from './mapView';

const item = (id: string, more: Partial<MapItem> = {}): MapItem => ({
  id,
  name: id,
  lat: 50,
  lon: 14,
  ...more,
});

describe('mergeItems', () => {
  it('joins items sharing an id, the first one’s data first', () => {
    const merged = mergeItems([
      item('a', { name: 'Our Bar', ids: ['osm:node:1'], sources: ['list'] }),
      item('osm:node:1', { name: 'Bar', phone: '123', ids: ['osm:node:1'], sources: ['osm'] }),
      item('b', { sources: ['list'] }),
    ]);
    expect(merged).toHaveLength(2);
    expect(merged[0]).toMatchObject({ name: 'Our Bar', phone: '123', sources: ['list', 'osm'] });
  });

  it('joins two places through a third that knows both ids', () => {
    const merged = mergeItems([
      item('a', { ids: ['osm:node:1'] }),
      item('b', { ids: ['gplace:X'] }),
      item('page', { ids: ['gplace:X', 'osm:node:1'] }),
      item('d', { ids: ['gplace:X'] }),
    ]);
    expect(merged).toHaveLength(1);
    expect(merged[0]?.name).toBe('a');
  });

  it('keeps places of two sources with the same own id apart', () => {
    expect(mergeItems([item('1', { sources: ['a'] }), item('1', { sources: ['b'] })])).toHaveLength(
      2
    );
  });

  it('draws a Google place once OpenStreetMap has it too', () => {
    const google = item('gplace:X', { ids: ['gplace:X'], offMap: true });
    expect(mergeItems([google])[0]?.offMap).toBe(true);
    expect(mergeItems([google, item('o', { ids: ['gplace:X'] })])[0]?.offMap).toBeFalsy();
  });

  it('is quick for thousands of places', () => {
    const many = Array.from({ length: 12_000 }, (_, i) =>
      item(`x${i}`, { ids: [`osm:node:${i % 6000}`], sources: ['s'] })
    );
    const start = performance.now();
    expect(mergeItems(many)).toHaveLength(6000);
    expect(performance.now() - start).toBeLessThan(2000);
  });
});

describe('links', () => {
  it('links the place itself where its id is known, else its point', () => {
    expect(osmLink(item('osm:way:5'))).toBe('https://www.openstreetmap.org/way/5');
    expect(googleLink(item('a', { name: 'Bar', ids: ['gplace:ChIJx'] }))).toContain(
      'query_place_id=ChIJx'
    );
    expect(googleLink(item('a', { ids: ['gcid:77'] }))).toBe('https://maps.google.com/?cid=77');
    expect(googleLink(item('a'))).toContain('query=50%2C14');
  });

  it('takes only web addresses from places', () => {
    expect(webLink('javascript:alert(1)')).toBeUndefined();
    expect(webLink('data:text/html,x')).toBeUndefined();
    expect(webLink('bar.example/menu')).toBe('https://bar.example/menu');
  });

  it('gives a venue field’s value, without Google’s position', () => {
    expect(venueOf(item('osm:node:1', { name: 'Bar', address: 'Bar, Main St' }))).toMatchObject({
      name: 'Bar, Main St',
      osmType: 'node',
      osmId: '1',
      lat: 50,
    });
    expect(venueOf(item('g', { ids: ['gplace:X'], offMap: true }))).not.toHaveProperty('lat');
  });

  it('reads WorldTrip’s parameters and writes them back', () => {
    const link = linkFromParams(new URLSearchParams('lat=50.08&lng=14.42&zoom=17&venue=Bar&s=x'));
    expect(link).toEqual({ view: { lat: 50.08, lon: 14.42, zoom: 17 }, placeName: 'Bar' });
    expect(linkFromParams(new URLSearchParams('lat=1&lon=2&radius_km=3')).view?.zoom).toBe(14);
    expect(linkFromParams(new URLSearchParams('osm=node/12')).placeId).toBe('osm:node:12');
    expect(linkFromParams(new URLSearchParams('lat=&lng=')).view).toBeUndefined();
    const params = paramsForView(
      { lat: 1, lon: 2, zoom: 16.4 },
      item('osm:node:1', { name: 'Bar' }),
      new URLSearchParams('disabled=beer&radius_km=3')
    );
    expect(Object.fromEntries(params)).toEqual({
      disabled: 'beer',
      lat: '50.00000',
      lng: '14.00000',
      zoom: '16',
      venue: 'Bar',
      osm: 'node:1',
    });
  });

  it('finds the linked place by id, then name', () => {
    const places = [item('1', { name: 'Old Bar Prague' }), item('2', { name: 'Bar X' })];
    expect(findLinked(places, { placeName: 'bar x' })?.id).toBe('2');
    expect(findLinked(places, { placeName: 'Old Bar' })?.id).toBe('1');
    expect(findLinked(places, { placeName: 'zz' })).toBeUndefined();
  });
});

describe('recordToItem', () => {
  it('reads WorldTrip’s places', () => {
    expect(
      recordToItem({
        id: 7,
        name: 'Café',
        lat: '50.1',
        lng: 14.4,
        type: 'coffee',
        website: 'javascript:x',
        extensions: {
          googlePlaceId: 'ChIJabc',
          cid: '123',
          rating: '4.5',
          osmType: 'way',
          osmId: '9',
        },
      })
    ).toMatchObject({
      id: '7',
      lat: 50.1,
      lon: 14.4,
      category: 'coffee',
      rating: 4.5,
      website: undefined,
      ids: ['osm:way:9', 'gplace:ChIJabc', 'gcid:123'],
    });
    expect(recordToItem({ name: 'x', coordinates: { lat: 1, lng: 2 } })).toMatchObject({ lon: 2 });
  });

  it('reads GeoJSON and leaves out what has no position', () => {
    const geo = {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [14.4, 50.1] },
          properties: { name: 'P' },
        },
        { type: 'Feature', geometry: null, properties: { name: 'none' } },
      ],
    };
    const items = recordsOf(geo).map((r, i) => recordToItem(r, i));
    expect(items[0]).toMatchObject({ name: 'P', lat: 50.1, lon: 14.4, category: undefined });
    expect(items[1]).toBeUndefined();
    expect(recordToItem({ lat: 95, lon: 0 })).toBeUndefined();
  });

  it("doesn't take a post's text as the name of a place another source names", () => {
    const at = { id: 'osm:node:7', lat: 1, lon: 2 };
    const post = { ...at, name: 'Lovely', description: 'Lovely spot', events: [] };
    expect(mergeItems([post, { ...at, name: 'Bar' }])).toMatchObject([
      { name: 'Bar', description: 'Lovely spot' },
    ]);
  });
});
