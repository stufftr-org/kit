/**
 * @stufftr/map - The state of an open map, without a UI: what it shows, its places from every
 * source, the search and the open place
 *
 * One store per map. The Lit elements, the React components and `/browser`'s Leaflet map all read
 * its state (`get`, `subscribe`, as React's `useSyncExternalStore` takes them) and call its
 * functions, so any other UI can too.
 */

import type { GeoBounds } from '@stufftr/core/helpers/geoArea';
import { type MapItem, mergeItems, placeIds } from './mapItem';
import type { MapSource } from './mapSource';
import { findLinked, type MapLink, type MapView, PLACE_ZOOM, WORLD_VIEW } from './mapView';
import {
  defaultProviders,
  type SearchHit,
  type SearchProvider,
  type SearchRequest,
} from './placeSearch';

/** Where the map should go: drawn once per object */
export type MapTarget = { view: MapView; bounds?: GeoBounds };

export interface SourceState {
  loading: boolean;
  /** Why its last answer failed; the places it gave before stay */
  error?: string;
  /** The map shows too large an area to ask it (`minZoom`) */
  zoomIn: boolean;
  count: number;
  hidden: boolean;
}

export interface SearchGroup {
  id: string;
  label?: string;
  hits: readonly SearchHit[];
  loading: boolean;
  error?: string;
}

export interface MapState {
  view: MapView;
  bounds?: GeoBounds;
  target: MapTarget;
  items: readonly MapItem[];
  sources: Readonly<Record<string, SourceState>>;
  selected?: MapItem;
  /** The open place's wiki page (`30818:<pubkey>:<d-tag>`), `null` when there is none, unset while looking */
  page?: string | null;
  query: string;
  groups: readonly SearchGroup[];
  /** Searches that wait for Enter: there is more to ask than what is shown */
  canSubmit: boolean;
}

export interface MapStoreOptions {
  sources?: readonly MapSource[];
  /** Default `defaultProviders()` */
  search?: readonly SearchProvider[];
  /** Finds the open place's wiki page, e.g. `findPlacePage`; without it none is looked for */
  findPage?: (item: MapItem) => Promise<string | undefined>;
  view?: MapView;
  /** A place to open when the map's sources have it (`linkFromParams`) */
  link?: MapLink;
  /** After the map stopped moving (ms); default 300 */
  settleMs?: number;
  /** After the last key (ms); default 300 */
  typingMs?: number;
}

export interface MapStore {
  get: () => MapState;
  subscribe: (listener: () => void) => () => void;
  sources: () => readonly MapSource[];
  setSources: (sources: readonly MapSource[]) => void;
  setSearch: (providers: readonly SearchProvider[]) => void;
  showSource: (id: string, shown: boolean) => void;
  /** Asks every source again for the area in view */
  reload: () => void;
  /** The map tells where it is */
  moved: (view: MapView, bounds: GeoBounds) => void;
  /** Moves the map */
  goTo: (view: MapView, bounds?: GeoBounds) => void;
  openLink: (link: MapLink) => void;
  select: (item: MapItem | undefined, options?: { move?: boolean }) => void;
  setQuery: (text: string) => void;
  /** Asks every search, also those that wait for Enter */
  submitSearch: () => void;
  pick: (hit: SearchHit) => Promise<void>;
  clearSearch: () => void;
  destroy: () => void;
}

const SEARCH_FROM = 2;
const NEW_SOURCE: SourceState = { loading: false, zoomIn: false, count: 0, hidden: false };
const messageOf = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

const samePlace = (a: MapItem, b: MapItem): boolean =>
  a.id === b.id || placeIds(a).some((id) => placeIds(b).includes(id));

export function createMapStore(options: MapStoreOptions = {}): MapStore {
  const { settleMs = 300, typingMs = 300 } = options;
  const listeners = new Set<() => void>();
  const found = new Map<string, readonly MapItem[]>();
  const asked = new Map<string, AbortController>();
  let sources: readonly MapSource[] = [];
  let providers = options.search ?? defaultProviders();
  let link: MapLink | undefined = options.link;
  /** The open place: a search or the app may know it where no source does */
  let extra: MapItem | undefined;
  let searching = new AbortController();
  let settle: ReturnType<typeof setTimeout> | undefined;
  let typing: ReturnType<typeof setTimeout> | undefined;
  let gone = false;

  const start = options.link?.view ?? options.view ?? WORLD_VIEW;
  let state: MapState = {
    view: start,
    target: { view: start },
    items: [],
    sources: {},
    query: '',
    groups: [],
    canSubmit: false,
  };

  const set = (next: Partial<MapState>): void => {
    if (gone) return;
    state = { ...state, ...next };
    for (const listener of [...listeners]) listener();
  };

  const sourceState = (id: string, next: Partial<SourceState>) => ({
    sources: { ...state.sources, [id]: { ...NEW_SOURCE, ...state.sources[id], ...next } },
  });

  /** The visible sources' places as one list, and the open place with what they know of it */
  const gather = (all: Pick<MapState, 'sources'> = state): Partial<MapState> => {
    const shown = sources
      .filter((source) => !all.sources[source.id]?.hidden)
      .flatMap((source) => found.get(source.id) ?? []);
    const items = mergeItems(extra ? [...shown, extra] : shown);
    const { selected } = state;
    return { items, selected: selected && (items.find((i) => samePlace(i, selected)) ?? selected) };
  };

  const openLinked = (): void => {
    const item = link && findLinked(state.items, link);
    if (!item) return;
    link = undefined;
    select(item);
  };

  const receive = (source: MapSource, items: readonly MapItem[], next: Partial<SourceState>) => {
    found.set(
      source.id,
      items.map((item) => ({ ...item, sources: [source.id] }))
    );
    const updated = sourceState(source.id, { ...next, count: items.length });
    set({ ...updated, ...gather(updated) });
    openLinked();
  };

  const ask = async (source: MapSource): Promise<void> => {
    const { bounds, view } = state;
    if (state.sources[source.id]?.hidden || (!bounds && !source.whole)) return;
    asked.get(source.id)?.abort();
    if (view.zoom < (source.minZoom ?? 0)) {
      asked.delete(source.id);
      set(sourceState(source.id, { loading: false, zoomIn: true }));
      return;
    }
    const request = new AbortController();
    asked.set(source.id, request);
    set(sourceState(source.id, { loading: true, zoomIn: false, error: undefined }));
    const current = () => asked.get(source.id) === request && !gone;
    const answer = await source
      .query({
        bounds: bounds ?? { north: 90, south: -90, east: 180, west: -180 },
        zoom: view.zoom,
        signal: request.signal,
        onUpdate: (items) => {
          if (current() && items.length > 0) receive(source, items, { loading: true });
        },
      })
      .catch((error: unknown) => ({ success: false as const, error }));
    if (!current()) return;
    if (answer.success) receive(source, answer.data, { loading: false });
    else set(sourceState(source.id, { loading: false, error: messageOf(answer.error) }));
  };

  const askAll = (which: (source: MapSource) => boolean = () => true): void => {
    for (const source of sources.filter(which)) void ask(source);
  };

  const setSources = (next: readonly MapSource[]): void => {
    const before = sources;
    sources = next;
    for (const old of before) {
      if (next.includes(old)) continue;
      asked.get(old.id)?.abort();
      asked.delete(old.id);
      found.delete(old.id);
    }
    const states = Object.fromEntries(
      next.map((source) => [source.id, state.sources[source.id] ?? NEW_SOURCE])
    );
    set({ sources: states, ...gather({ sources: states }) });
    askAll((source) => !before.includes(source));
  };

  const goTo = (view: MapView, bounds?: GeoBounds): void =>
    set({ target: { view, ...(bounds ? { bounds } : {}) } });

  function select(item: MapItem | undefined, { move = true }: { move?: boolean } = {}): void {
    const had = extra;
    extra = item;
    state = { ...state, selected: item, page: undefined };
    // The place joins those of the sources: an id a search found is known on the map's place too
    set(item || had ? gather() : {});
    if (item && move) {
      goTo({ lat: item.lat, lon: item.lon, zoom: Math.max(state.view.zoom, PLACE_ZOOM) });
    }
    if (item) void lookForPage(item);
  }

  async function lookForPage(item: MapItem): Promise<void> {
    if (!options.findPage) return;
    const page = await options.findPage(state.selected ?? item).catch(() => undefined);
    // Unless another place was opened meanwhile; the same one may be a new object by now
    if (extra === item) set({ page: page ?? null });
  }

  // ── Search ─────────────────────────────────────────────────────────

  const setGroup = (id: string, next: Partial<SearchGroup>): void =>
    set({ groups: state.groups.map((group) => (group.id === id ? { ...group, ...next } : group)) });

  const search = (which: (provider: SearchProvider) => boolean): void => {
    searching.abort();
    searching = new AbortController();
    const { signal } = searching;
    const enabled = providers.filter((p) => p.enabled?.() ?? true);
    const asking = enabled.filter(which);
    const request: SearchRequest = {
      text: state.query.trim(),
      // Only a map of some region prefers it: from the whole world, results from anywhere
      ...(state.view.zoom >= 8 ? { near: state.view } : {}),
      items: state.items,
      signal,
    };
    set({
      groups: asking.map(({ id, label }) => ({ id, label, hits: [], loading: true })),
      canSubmit: asking.length < enabled.length,
    });
    for (const provider of asking) {
      provider.search(request).then(
        (hits) => {
          if (!signal.aborted) setGroup(provider.id, { hits, loading: false });
        },
        (error: unknown) => {
          if (!signal.aborted) setGroup(provider.id, { loading: false, error: messageOf(error) });
        }
      );
    }
  };

  const clearSearch = (): void => {
    clearTimeout(typing);
    searching.abort();
    set({ query: '', groups: [], canSubmit: false });
  };

  const store: MapStore = {
    get: () => state,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    sources: () => sources,
    setSources,
    setSearch: (next) => {
      providers = next;
    },
    showSource: (id, shown) => {
      const updated = sourceState(id, { hidden: !shown });
      set({ ...updated, ...gather(updated) });
      if (shown) askAll((source) => source.id === id && !(source.whole && found.has(id)));
    },
    reload: () => askAll(),
    moved: (view, bounds) => {
      if (gone) return;
      set({ view, bounds });
      clearTimeout(settle);
      settle = setTimeout(() => askAll((source) => !source.whole), settleMs);
    },
    goTo,
    openLink: (next) => {
      link = next;
      if (next.view) goTo(next.view);
      openLinked();
    },
    select,
    setQuery: (text) => {
      clearTimeout(typing);
      searching.abort();
      if (text.trim().length < SEARCH_FROM)
        return set({ query: text, groups: [], canSubmit: false });
      set({ query: text });
      typing = setTimeout(() => search((provider) => provider.asYouType()), typingMs);
    },
    submitSearch: () => {
      clearTimeout(typing);
      if (state.query.trim().length >= SEARCH_FROM) search(() => true);
    },
    pick: async (hit) => {
      clearSearch();
      if (hit.kind === 'area') {
        const { lat, lon } = hit.item;
        return goTo({ lat, lon, zoom: 12 }, hit.bounds);
      }
      select(hit.item);
      const resolved = await hit.resolve?.();
      // Unless another place was opened meanwhile
      if (
        resolved &&
        resolved !== hit.item &&
        state.selected &&
        samePlace(state.selected, hit.item)
      )
        select(resolved);
    },
    clearSearch,
    destroy: () => {
      gone = true;
      clearTimeout(settle);
      clearTimeout(typing);
      searching.abort();
      for (const request of asked.values()) request.abort();
      listeners.clear();
    },
  };
  setSources(options.sources ?? []);
  return store;
}
