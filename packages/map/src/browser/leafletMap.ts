/**
 * @stufftr/map/browser - A map's state drawn with Leaflet: pins and clusters of its places, moving
 * where the state says and telling where it is. Loaded by `mountMap` when a map is on the page.
 */

import type { GeoCoordinates } from '@stufftr/core/helpers/geohash';
import { iconSvg } from '@stufftr/ui';
import L from 'leaflet';
import { type ClusterOptions, indexPins, type MapPin, type PinIndex } from '../clusters';
import { mapConfig, OSM_ATTRIBUTION } from '../mapConfig';
import type { MapItem } from '../mapItem';
import { DEFAULT_MAP_MESSAGES, type MapMessages } from '../mapMessages';
import type { MapStore, MapTarget } from '../mapStore';
import { addBackground } from './background';

// Leaflet puts itself on `window.L` when it loads: give a page back its own (WorldTrip had to pin
// it), and keep ours for the CDN bundle's separate vector tiles
L.noConflict();
(globalThis as Record<symbol, unknown>)[Symbol.for('stufftr.leaflet')] = L;

export interface MapOptions {
  /** `pick`: a press on the map sets the point; `browse` (default): it closes the open place */
  mode?: 'browse' | 'pick';
  /** The chosen point, in `pick` mode */
  point?: GeoCoordinates | null;
  onPoint?: (point: GeoCoordinates) => void;
  /** How places join; `false` never */
  cluster?: ClusterOptions | false;
  /** A place's pin, instead of its source's icon: an element, or markup of the app's own (not of places' data) */
  pin?: (item: MapItem, state: { selected: boolean }) => HTMLElement | string | undefined;
  /** Where the user is, once located */
  user?: GeoCoordinates | null;
  /** Default true */
  scrollWheelZoom?: boolean;
  messages?: Partial<MapMessages>;
  /** The page or component has `mapCss` already */
  styled?: boolean;
  /** The background can't be loaded or drawn; places still are */
  onError?: (error: Error) => void;
}

export interface LeafletMap {
  update: (options: MapOptions) => void;
  destroy: () => void;
  map: L.Map;
}

const clusterSize = (count: number): number => (count >= 100 ? 50 : count >= 10 ? 40 : 30);

const element = (className: string, content: string | Node = ''): HTMLElement => {
  const el = document.createElement('div');
  el.className = className;
  el.append(content);
  return el;
};

const divIcon = (content: HTMLElement, size: number, className = ''): L.DivIcon =>
  L.divIcon({ html: content, className, iconSize: [size, size], iconAnchor: [size / 2, size / 2] });

export function createLeafletMap(
  container: HTMLElement,
  store: MapStore,
  initial: MapOptions
): LeafletMap {
  let options = initial;
  const text = (): MapMessages => ({ ...DEFAULT_MAP_MESSAGES, ...options.messages });
  const { view } = store.get().target;
  const map = L.map(container, {
    center: [view.lat, view.lon],
    zoom: view.zoom,
    minZoom: 2,
    maxZoom: 19,
    zoomControl: false,
    scrollWheelZoom: options.scrollWheelZoom ?? true,
    maxBounds: [
      [-90, -Infinity],
      [90, Infinity],
    ],
    maxBoundsViscosity: 1,
    worldCopyJump: true,
  });
  map.attributionControl.setPrefix(false);
  L.control.zoom({ position: 'topright' }).addTo(map);
  const layer = L.layerGroup().addTo(map);

  // ── Pins ───────────────────────────────────────────────────────────

  let index: PinIndex = () => [];
  let indexed: { items: readonly MapItem[]; cluster: MapOptions['cluster'] } | undefined;
  const drawn = new Map<string, { marker: L.Marker; look: unknown[] }>();

  const placePin = (item: MapItem, selected: boolean): HTMLElement => {
    const own = options.pin?.(item, { selected });
    if (own !== undefined) {
      const holder = element('str-map-pin custom');
      if (typeof own === 'string') holder.innerHTML = own;
      else holder.append(own);
      return holder;
    }
    const source = store.sources().find((s) => s.id === item.sources?.[0]);
    const pin = element('str-map-pin', source?.icon ?? '');
    if (!source?.icon) pin.innerHTML = iconSvg('location');
    if (source?.color) pin.style.setProperty('--str-map-pin', source.color);
    return pin;
  };

  const isSelected = (item: MapItem): boolean => item === store.get().selected;

  const iconOf = (pin: MapPin): L.DivIcon => {
    if (pin.kind === 'cluster') {
      const count = String(pin.count);
      return divIcon(element('str-map-cluster', count), clusterSize(pin.count));
    }
    const selected = isSelected(pin.item);
    return divIcon(placePin(pin.item, selected), 32, selected ? 'selected' : '');
  };

  const press = (pin: MapPin): void => {
    if (pin.kind === 'item') store.select(pin.item, { move: false });
    else map.setView([pin.lat, pin.lon], Math.min(pin.opensAt, map.getMaxZoom()));
  };

  const addMarker = (pin: MapPin): L.Marker => {
    const title = pin.kind === 'cluster' ? text().cluster(pin.count) : pin.item.name;
    const marker = L.marker([pin.lat, pin.lon], { icon: iconOf(pin), title, alt: title });
    // Leaflet makes pins focusable buttons, but presses them on Enter only and doesn't name them
    marker.on('add', () => marker.getElement()?.setAttribute('aria-label', title));
    marker.on('click', () => press(pin));
    return marker.addTo(layer);
  };

  /** What a pin looks like: drawn again when any of it changes */
  const lookOf = (pin: MapPin): unknown[] =>
    pin.kind === 'cluster'
      ? [pin.count]
      : [pin.item, isSelected(pin.item), options.pin, store.sources()];

  const undraw = (which: (key: string) => boolean): void => {
    for (const [key, { marker }] of drawn) {
      if (!which(key)) continue;
      marker.remove();
      drawn.delete(key);
    }
  };

  const drawPin = (pin: MapPin): void => {
    const look = lookOf(pin);
    const old = drawn.get(pin.key);
    if (old && look.every((value, i) => value === old.look[i])) return;
    const focused = old !== undefined && old.marker.getElement() === currentFocus();
    old?.marker.remove();
    const marker = addMarker(pin);
    drawn.set(pin.key, { marker, look });
    if (focused) marker.getElement()?.focus();
  };

  const drawPins = (): void => {
    const { items, bounds } = store.get();
    if (!bounds) return;
    if (indexed?.items !== items || indexed.cluster !== options.cluster) {
      indexed = { items, cluster: options.cluster };
      index = indexPins(items, options.cluster);
      // Clusters' keys name other places in a new index
      undraw((key) => key.startsWith('cluster:'));
    }
    const pins = index(bounds, map.getZoom());
    const wanted = new Set(pins.map((pin) => pin.key));
    undraw((key) => !wanted.has(key));
    for (const pin of pins) drawPin(pin);
  };

  const currentFocus = (): Element | null => {
    const root = container.getRootNode() as Document | ShadowRoot;
    return root.activeElement;
  };

  // ── The chosen point, the user ─────────────────────────────────────

  let pointMarker: L.Marker | undefined;
  let userMarker: L.Marker | undefined;

  const placeAt = (
    old: L.Marker | undefined,
    at: GeoCoordinates | null | undefined,
    icon: () => L.DivIcon
  ): L.Marker | undefined => {
    if (!at) {
      old?.remove();
      return undefined;
    }
    return (
      old?.setLatLng([at.lat, at.lon]) ??
      L.marker([at.lat, at.lon], { icon: icon(), interactive: false, keyboard: false }).addTo(map)
    );
  };

  const drawPoints = (): void => {
    const picks = options.mode === 'pick';
    const pin = () => {
      const el = element('str-map-pin');
      el.innerHTML = iconSvg('location');
      return divIcon(el, 32);
    };
    pointMarker = placeAt(pointMarker, picks ? options.point : null, pin);
    userMarker = placeAt(userMarker, picks ? null : options.user, () =>
      divIcon(element('str-map-you'), 20)
    );
  };

  // ── Moving ─────────────────────────────────────────────────────────

  let target: MapTarget = store.get().target;
  const hasSize = (): boolean => container.clientWidth > 0 && container.clientHeight > 0;
  let wasHidden = !hasSize();

  const go = (animate?: boolean): void => {
    const { view: to, bounds } = target;
    if (!hasSize()) {
      wasHidden = true;
      map.setView([to.lat, to.lon], to.zoom, { animate: false });
    } else if (bounds) {
      map.fitBounds(
        [
          [bounds.south, bounds.west],
          [bounds.north, bounds.east < bounds.west ? bounds.east + 360 : bounds.east],
        ],
        { animate }
      );
    } else map.setView([to.lat, to.lon], to.zoom, { animate });
  };

  const report = (): void => {
    if (!hasSize()) return;
    const center = map.getCenter().wrap();
    const area = map.getBounds();
    store.moved(
      { lat: center.lat, lon: center.lng, zoom: map.getZoom() },
      {
        north: area.getNorth(),
        south: area.getSouth(),
        east: area.getEast(),
        west: area.getWest(),
      }
    );
  };

  const attributions = new Set<string>();
  const drawAttribution = (): void => {
    // OpenStreetMap is named once: for the tiles, else for a source
    const tiles = mapConfig().tiles;
    const named = tiles.attribution?.includes(OSM_ATTRIBUTION) ?? tiles.url !== undefined;
    for (const { attribution } of store.sources()) {
      if (!attribution || attributions.has(attribution)) continue;
      if (named && attribution === OSM_ATTRIBUTION) continue;
      attributions.add(attribution);
      map.attributionControl.addAttribution(attribution);
    }
  };

  map.on('moveend', report);
  map.on('click', ({ latlng }: L.LeafletMouseEvent) => {
    const { lat, lng } = latlng.wrap();
    if (options.mode === 'pick') options.onPoint?.({ lat, lon: lng });
    else store.select(undefined);
  });

  const removeBackground = addBackground(L, map, (error) => options.onError?.(error));
  const stopStore = store.subscribe(() => {
    const next = store.get().target;
    if (next !== target) {
      target = next;
      go();
    }
    drawAttribution();
    drawPins();
  });
  // Shown in a tab or dialog later, or resized: Leaflet measures only when told
  const resized = new ResizeObserver(() => {
    map.invalidateSize({ pan: false });
    if (wasHidden && hasSize()) {
      wasHidden = false;
      go(false);
    }
    report();
  });
  resized.observe(container);
  if (target.bounds) go();
  drawAttribution();
  drawPoints();
  report();

  return {
    map,
    update: (next) => {
      options = next;
      if (next.scrollWheelZoom === false) map.scrollWheelZoom.disable();
      else map.scrollWheelZoom.enable();
      container.classList.toggle('leaflet-crosshair', next.mode === 'pick');
      drawPoints();
      drawPins();
    },
    destroy: () => {
      resized.disconnect();
      stopStore();
      removeBackground();
      map.remove();
    },
  };
}
