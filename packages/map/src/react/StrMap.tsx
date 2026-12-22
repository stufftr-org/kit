'use client';

import type { GeoBounds } from '@stufftr/core/helpers/geoArea';
import type { GeoCoordinates } from '@stufftr/core/helpers/geohash';
import {
  type CSSProperties,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { MapOptions } from '../browser/leafletMap';
import { locateUser } from '../browser/locate';
import { type MountedMap, mountMap } from '../browser/mountMap';
import { loadMapSettings } from '../browser/userSettings';
import type { MapItem } from '../mapItem';
import { DEFAULT_MAP_MESSAGES, type MapMessages } from '../mapMessages';
import type { MapSource } from '../mapSource';
import type { MapState, MapStore } from '../mapStore';
import type { MapLink, MapView } from '../mapView';
import { chooseSelected } from '../pickMode';
import { findPlacePage } from '../placePage';
import type { SearchProvider } from '../placeSearch';
import { sourceStatus } from '../searchResults';
import { Icon } from './icon';
import { StrMapSearch } from './StrMapSearch';
import { StrPlace } from './StrPlace';
import { useMapState, useMapStore } from './useMapStore';

export interface StrMapProps {
  /** The map's state from `useMapStore`, to use it beside the map; else made from the props */
  store?: MapStore;
  /** Memoize it: a new source is asked again */
  sources?: readonly MapSource[];
  search?: readonly SearchProvider[];
  center?: GeoCoordinates;
  zoom?: number;
  /** A shared link's place and view (`linkFromParams(searchParams)`) */
  link?: MapLink;
  mode?: 'browse' | 'pick';
  /** The chosen point (`mode="pick"`) */
  point?: GeoCoordinates | null;
  relays?: readonly string[];
  cluster?: MapOptions['cluster'];
  pin?: MapOptions['pin'];
  scrollWheelZoom?: boolean;
  showSearch?: boolean;
  showLocate?: boolean;
  showSources?: boolean;
  /** Instead of the place's card, e.g. the app's own; `null` for none */
  renderDetail?: ((item: MapItem, state: MapState) => ReactNode) | null;
  onSelect?: (item: MapItem | undefined) => void;
  onBoundsChange?: (bounds: GeoBounds, view: MapView) => void;
  /** `mode="pick"`: a point, or a place (`item`), was chosen */
  onPoint?: (point: GeoCoordinates, item?: MapItem) => void;
  /** Shows "Add a review" in the card */
  onReview?: (item: MapItem) => void;
  /**
   * The post type of a place's page (its manifest's id or address): the card shows the whole page,
   * with `@stufftr/plugin-venue/components` and `@stufftr/web/components` loaded
   */
  placeType?: string;
  /** Looks up the place's wiki page and shows its button */
  onWiki?: (item: MapItem, page: string | null) => void;
  messages?: Partial<MapMessages>;
  className?: string;
  style?: CSSProperties;
  /** Beside the search */
  children?: ReactNode;
}

/** The latest value, for callbacks that shouldn't mount the map again */
const useLatest = <T,>(value: T) => {
  const ref = useRef(value);
  ref.current = value;
  return ref;
};

/** Tells the app what happened on the map */
function useMapCallbacks(store: MapStore, props: StrMapProps): void {
  const latest = useLatest(props);
  useEffect(() => {
    let last = store.get();
    return store.subscribe(() => {
      const { mode, onPoint } = latest.current;
      if (mode === 'pick' && chooseSelected(store, (point, item) => onPoint?.(point, item))) return;
      // After choosing, which closes the place again: that isn't a change to tell
      const before = last;
      last = store.get();
      const { selected, bounds, view } = last;
      if (before.selected?.id !== selected?.id) latest.current.onSelect?.(selected);
      if (bounds && before.bounds !== bounds) latest.current.onBoundsChange?.(bounds, view);
    });
  }, [store, latest]);
}

/** Moves the map when the app asks for another view or link */
function useMapView(store: MapStore, { center, zoom, link }: StrMapProps): void {
  const first = useRef(true);
  const lat = center?.lat;
  const lon = center?.lon;
  useEffect(() => {
    if (first.current || lat === undefined || lon === undefined) return;
    store.goTo({ lat, lon, zoom: zoom ?? store.get().view.zoom });
  }, [store, lat, lon, zoom]);
  // A link by its content: an app may make it in each render
  const linked = JSON.stringify(link ?? null);
  useEffect(() => {
    if (!first.current && linked !== 'null') store.openLink(JSON.parse(linked) as MapLink);
  }, [store, linked]);
  useEffect(() => {
    first.current = false;
    return () => {
      first.current = true;
    };
  }, []);
}

function Sources({
  store,
  state,
  problem,
  chips,
  text,
}: {
  store: MapStore;
  state: MapState;
  problem: string;
  chips: boolean;
  text: MapMessages;
}) {
  const sources = store.sources();
  const status = sourceStatus(sources, state.sources, text);
  const lines = [...status.lines, ...(problem ? [problem] : [])];
  return (
    <div className="str-map-bottom">
      <div className="str-map-status" role="status" hidden={lines.length === 0}>
        {lines.map((line) => (
          <div key={line}>{line}</div>
        ))}
        {status.failed && (
          <button type="button" className="str-button str-text str-small" onClick={store.reload}>
            {text.retry}
          </button>
        )}
      </div>
      {chips && sources.length > 1 && (
        <fieldset className="str-map-sources" aria-label={text.sources}>
          {sources.map((source) => {
            const { hidden = false, count = 0 } = state.sources[source.id] ?? {};
            return (
              <button
                key={source.id}
                type="button"
                className="str-chip"
                aria-pressed={!hidden}
                onClick={() => store.showSource(source.id, hidden)}
              >
                {source.icon} {source.label ?? source.id}
                {count > 0 && ` (${count})`}
              </button>
            );
          })}
        </fieldset>
      )}
    </div>
  );
}

/**
 * Places from `sources` on one map, with search, the user's position and an open place's card: the
 * same map as <str-map>, in React. Renders an empty box on a server; the map itself is drawn in
 * the browser, so Next.js needs no `dynamic(…, { ssr: false })`.
 */
export function StrMap(props: StrMapProps) {
  const { mode = 'browse', point, cluster, pin, messages, scrollWheelZoom = true } = props;
  const { relays, center, zoom = 13, renderDetail } = props;
  const latest = useLatest(props);
  const own = useMapStore({
    sources: props.store ? undefined : props.sources,
    search: props.search,
    link: props.link,
    view: center && { ...center, zoom },
    findPage: async (item) => {
      const { onWiki, relays: from } = latest.current;
      return onWiki ? findPlacePage(item, from && [...from]) : undefined;
    },
  });
  const store = props.store ?? own;
  const state = useMapState(store);
  const m = useMemo(() => ({ ...DEFAULT_MAP_MESSAGES, ...messages }), [messages]);
  const canvas = useRef<HTMLDivElement>(null);
  const mounted = useRef<MountedMap>(undefined);
  const [user, setUser] = useState<GeoCoordinates>();
  const [locating, setLocating] = useState(false);
  const [problem, setProblem] = useState('');
  useMapCallbacks(store, props);
  useMapView(store, props);

  const onPoint = useCallback((at: GeoCoordinates) => latest.current.onPoint?.(at), [latest]);
  const options = useMemo<MapOptions>(
    () => ({ mode, point, onPoint, cluster, pin, user, scrollWheelZoom, messages }),
    [mode, point, onPoint, cluster, pin, user, scrollWheelZoom, messages]
  );
  const latestOptions = useLatest(options);

  useEffect(() => {
    if (!canvas.current) return;
    void loadMapSettings();
    // Its own element: Leaflet can't use one again (React's strict mode mounts twice)
    const container = document.createElement('div');
    container.style.height = '100%';
    canvas.current.append(container);
    const map = mountMap(container, store, latestOptions.current);
    mounted.current = map;
    return () => {
      map.destroy();
      container.remove();
      mounted.current = undefined;
    };
  }, [store, latestOptions]);
  useEffect(() => mounted.current?.update(options), [options]);

  const locate = async (): Promise<void> => {
    setLocating(true);
    setProblem('');
    const found = await locateUser();
    setLocating(false);
    if (!found.success) return setProblem(m.locateFailed);
    setUser(found.data);
    store.goTo({ ...found.data, zoom: Math.max(store.get().view.zoom, 14) });
    if (mode === 'pick') onPoint(found.data);
  };

  const { selected } = state;
  const close = () => store.select(undefined);
  return (
    <div className={`str-map ${props.className ?? ''}`} style={props.style}>
      <section ref={canvas} className="str-map-canvas" aria-label={m.map} />
      <div className="str-map-top">
        {props.showSearch !== false && <StrMapSearch store={store} messages={messages} />}
        {props.children}
        {props.showLocate !== false && (
          <button
            type="button"
            className="str-icon-button str-map-locate"
            aria-label={m.locate}
            title={m.locate}
            disabled={locating}
            aria-busy={locating}
            onClick={() => void locate()}
          >
            <Icon name="locate" />
          </button>
        )}
      </div>
      <Sources
        store={store}
        state={state}
        problem={problem}
        chips={props.showSources !== false}
        text={m}
      />
      {selected && renderDetail !== null && (
        // biome-ignore lint/a11y/noStaticElementInteractions: Escape from anything in the card closes it
        <div
          className={props.placeType ? 'str-map-detail whole' : 'str-map-detail'}
          onKeyDown={(event) => event.key === 'Escape' && close()}
        >
          {renderDetail ? (
            renderDetail(selected, state)
          ) : (
            <StrPlace
              item={selected}
              page={state.page}
              placeType={props.placeType}
              relays={relays}
              messages={messages}
              onClose={close}
              onReview={props.onReview}
              onWiki={props.onWiki}
              reviews={props.onReview ? undefined : false}
            />
          )}
        </div>
      )}
    </div>
  );
}
