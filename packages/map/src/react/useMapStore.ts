'use client';

import { useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import type { MapItem } from '../mapItem';
import type { MapSource } from '../mapSource';
import { createMapStore, type MapState, type MapStore, type MapStoreOptions } from '../mapStore';

const NO_SOURCES: readonly MapSource[] = [];

/**
 * A map's state for a component's lifetime, e.g. to show its places in a list beside the map
 * (`<StrMap store={store} />`). `sources` and `search` may change (memoize them); the other
 * options count at the start.
 */
export function useMapStore(options: MapStoreOptions = {}): MapStore {
  const { sources, search } = options;
  const latest = useRef(options);
  latest.current = options;
  const store = useMemo(
    () =>
      createMapStore({
        ...latest.current,
        // Asked in an effect: a render that React throws away asks nothing
        sources: [],
        findPage: async (item: MapItem) => latest.current.findPage?.(item),
      }),
    []
  );
  // Stops asking when the component goes (React's strict mode mounts it again: then they are back)
  useEffect(() => () => store.setSources(NO_SOURCES), [store]);
  useEffect(() => {
    store.setSources(sources ?? NO_SOURCES);
  }, [store, sources]);
  useEffect(() => {
    if (search) store.setSearch(search);
  }, [store, search]);
  return store;
}

/** The map's state, drawn again on every change */
export const useMapState = (store: MapStore): MapState =>
  useSyncExternalStore(store.subscribe, store.get, store.get);
