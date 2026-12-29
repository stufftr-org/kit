'use client';

import { listSource, type MapItem, nostrSource, overpassSource, paramsForView } from '@stufftr/map';
import { StrMap, useMapState, useMapStore } from '@stufftr/map/react';
import { useMemo } from 'react';

const PRAGUE = { lat: 50.0833, lon: 14.4233, zoom: 13 };

const PLACES: MapItem[] = [
  { id: '1', name: 'Main railway station', lat: 50.0831, lon: 14.4353, category: 'station' },
  { id: '2', name: 'Letná park', lat: 50.0958, lon: 14.4213, category: 'park' },
];

/** Places from several sources, in React: rendered on the server as an empty box, drawn in the browser */
export default function MapPage() {
  const sources = useMemo(
    () => [
      nostrSource({ id: 'reviews', label: 'Reviews', icon: '★' }),
      overpassSource({
        id: 'btc',
        label: 'Takes Bitcoin',
        icon: '₿',
        filters: ['["payment:bitcoin"="yes"]', '["currency:XBT"="yes"]'],
      }),
      listSource({ id: 'ours', label: 'Our list', icon: '♥', items: PLACES }),
    ],
    []
  );
  const store = useMapStore({ sources, view: PRAGUE });
  const { items } = useMapState(store);
  return (
    <main className="example-page">
      <h1>Map</h1>
      <p className="example-intro">
        The map in React: reviews on Nostr, OpenStreetMap places that take Bitcoin, and two places
        written into this page. {items.length} places loaded.
      </p>
      <StrMap
        store={store}
        style={{ height: '32rem' }}
        onReview={(item) => console.log('review', item.name)}
        onBoundsChange={(_bounds, view) =>
          window.history.replaceState(null, '', `?${paramsForView(view, store.get().selected)}`)
        }
      />
    </main>
  );
}
