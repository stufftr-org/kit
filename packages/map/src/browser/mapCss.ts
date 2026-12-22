/**
 * @stufftr/map/browser - Styles of the map and its parts, for the Lit and React components alike:
 * the same classes, colored by the tokens (`--str-*`), so they are dark where the page is
 */

import { leafletCss } from './leafletCss';

const mapLooks = `
.leaflet-container { background: var(--str-color-surface-container); font: inherit; outline-offset: -2px; }
.leaflet-container:focus-visible { outline: 2px solid var(--str-color-primary); }
.leaflet-control-attribution { padding: 0 var(--str-space-1); font-size: var(--str-text-xs); background: color-mix(in srgb, var(--str-color-surface) 80%, transparent); color: var(--str-color-on-surface-variant); }
.leaflet-bottom .leaflet-control-attribution { margin: 0; }
.leaflet-control-attribution a { color: inherit; }
/* Under the row of 2.5rem buttons, as far from it as they are from each other */
.leaflet-top.leaflet-right { top: calc(2.5rem + 2 * var(--str-space-2)); right: var(--str-space-2); }
.leaflet-right .leaflet-control-zoom { margin: 0; }
.leaflet-control-zoom { display: flex; flex-direction: column; overflow: hidden; border-radius: var(--str-radius-sm); box-shadow: var(--str-elevation-2); }
.leaflet-control-zoom a { display: grid; place-items: center; width: 2.5rem; height: 2.5rem; font-size: var(--str-text-lg); text-decoration: none; background: var(--str-color-surface-container-lowest); color: var(--str-color-on-surface); }
.leaflet-control-zoom a:hover { background: var(--str-color-surface-container-high); }
.leaflet-control-zoom a:focus-visible { outline: 2px solid var(--str-color-primary); outline-offset: -2px; }
.leaflet-control-zoom a.leaflet-disabled { color: var(--str-color-outline); cursor: default; }
.str-map-pin { --str-map-pin: var(--str-color-primary); display: grid; place-items: center; width: 2rem; height: 2rem; box-sizing: border-box; border: 2px solid var(--str-map-pin); border-radius: 50%; background: var(--str-color-surface-container-lowest); color: var(--str-map-pin); box-shadow: var(--str-elevation-2); font-size: var(--str-text-md); line-height: 1; }
.str-map-pin svg { width: 1.25rem; height: 1.25rem; fill: currentColor; }
.str-map-pin.custom { border: 0; background: none; box-shadow: none; }
.leaflet-marker-icon.selected { z-index: 10000 !important; }
.leaflet-marker-icon.selected .str-map-pin { outline: 3px solid var(--str-color-error); outline-offset: 1px; }
.leaflet-marker-icon:focus-visible { outline: none; }
.leaflet-marker-icon:focus-visible > * { outline: 3px solid var(--str-color-primary); outline-offset: 1px; }
.str-map-cluster { display: grid; place-items: center; width: 100%; height: 100%; box-sizing: border-box; border: 2px solid var(--str-color-surface-container-lowest); border-radius: 50%; background: var(--str-color-primary); color: var(--str-color-on-primary); box-shadow: var(--str-elevation-2); font-size: var(--str-text-xs); font-weight: 700; }
.str-map-you { width: 100%; height: 100%; box-sizing: border-box; border: 3px solid var(--str-color-surface-container-lowest); border-radius: 50%; background: var(--str-color-info); box-shadow: 0 0 0 6px color-mix(in srgb, var(--str-color-info) 25%, transparent); }
`;

const partLooks = `
.str-map { position: relative; height: 100%; min-height: 12rem; overflow: hidden; border-radius: var(--str-radius-sm); container-type: inline-size; color: var(--str-color-on-surface); }
.str-map-canvas { position: absolute; inset: 0; z-index: 0; }
.str-map-status { max-height: 6rem; overflow-y: auto; }
.str-map-top { position: absolute; z-index: 2; inset: var(--str-space-2) var(--str-space-2) auto; display: flex; align-items: flex-start; gap: var(--str-space-2); pointer-events: none; }
.str-map-top > * { pointer-events: auto; }
.str-map-search { position: relative; flex: 0 1 24rem; min-width: 0; }
.str-map-search form, .str-map-search-row { display: flex; gap: var(--str-space-1); margin: 0; }
.str-map-search input { flex: 1; min-width: 0; box-shadow: var(--str-elevation-2); }
.str-map-results { margin-top: var(--str-space-1); max-height: min(20rem, 60cqh); overflow-y: auto; border-radius: var(--str-radius-sm); background: var(--str-color-surface-container-lowest); box-shadow: var(--str-elevation-2); font-size: var(--str-text-sm); }
.str-map-results [role="option"] { display: block; padding: var(--str-space-2) var(--str-space-3); cursor: pointer; }
.str-map-results [role="option"]:hover, .str-map-results [aria-selected="true"] { background: var(--str-color-surface-container-high); }
.str-map-result { display: flex; align-items: center; justify-content: space-between; gap: var(--str-space-2); }
.str-map-result > :first-child { min-width: 0; }
.str-map-result > .str-badge { flex: none; }
.str-map-result small { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: var(--str-text-xs); color: var(--str-color-on-surface-variant); }
.str-map-results p { margin: 0; padding: var(--str-space-2) var(--str-space-3); color: var(--str-color-on-surface-variant); }
.str-map-controls { display: flex; gap: var(--str-space-2); margin-inline-start: auto; }
.str-icon-button.str-map-control { flex: none; width: 2.5rem; height: 2.5rem; background: var(--str-color-surface-container-lowest); color: var(--str-color-on-surface); box-shadow: var(--str-elevation-2); }
.str-map-layers { position: relative; }
.str-map-layers summary { list-style: none; }
.str-map-layers summary::-webkit-details-marker { display: none; }
.str-map-layer-list { position: absolute; z-index: 1; inset: calc(100% + var(--str-space-1)) 0 auto auto; box-sizing: border-box; width: max-content; max-width: min(18rem, 70cqw); max-height: 15rem; margin: 0; padding: var(--str-space-1); border: 0; overflow-y: auto; border-radius: var(--str-radius-sm); background: var(--str-color-surface-container-lowest); box-shadow: var(--str-elevation-2); font-size: var(--str-text-sm); }
.str-map-layer-list label { display: flex; align-items: center; gap: var(--str-space-2); padding: var(--str-space-2); border-radius: var(--str-radius-sm); cursor: pointer; }
.str-map-layer-list label:hover { background: var(--str-color-surface-container-high); }
.str-map-layer-list .icon { flex: none; width: 1.5em; text-align: center; }
.str-map-layer-list .name { flex: 1; min-width: 0; }
.str-map-layer-list .muted { color: var(--str-color-on-surface-variant); }
.str-map-bottom { position: absolute; z-index: 1; inset: auto var(--str-space-2) var(--str-space-6) auto; display: flex; flex-direction: column; align-items: flex-end; gap: var(--str-space-2); max-width: calc(100% - 2 * var(--str-space-2)); }
.str-map-status { padding: var(--str-space-1) var(--str-space-2); border-radius: var(--str-radius-sm); background: var(--str-color-surface-container-lowest); box-shadow: var(--str-elevation-1); font-size: var(--str-text-xs); }
.str-map-status[hidden], .str-map-results[hidden] { display: none; }
.str-map-detail { position: absolute; z-index: 3; inset: auto auto var(--str-space-2) var(--str-space-2); width: min(22rem, calc(100% - 2 * var(--str-space-2))); max-height: calc(100% - 2 * var(--str-space-2)); overflow-y: auto; box-sizing: border-box; padding: var(--str-space-4); border-radius: var(--str-radius-md); background: var(--str-color-surface-container-lowest); box-shadow: var(--str-elevation-3); }
@container (max-width: 40rem) { .str-map-detail { inset: auto 0 0; width: 100%; max-height: 55%; border-radius: var(--str-radius-md) var(--str-radius-md) 0 0; } .str-map-detail.whole { max-height: 85%; } }
.str-place { display: flex; flex-direction: column; gap: var(--str-space-2); font-size: var(--str-text-sm); overflow-wrap: anywhere; }
.str-place > * { margin: 0; }
.str-place header { display: flex; align-items: flex-start; justify-content: space-between; gap: var(--str-space-2); }
.str-place h2 { margin: 0; font-size: var(--str-text-lg); line-height: 1.3; }
.str-place img { width: 100%; max-height: 10rem; object-fit: cover; border-radius: var(--str-radius-sm); }
.str-place .muted { color: var(--str-color-on-surface-variant); }
.str-place .links { display: flex; flex-wrap: wrap; align-items: center; gap: var(--str-space-2) var(--str-space-3); }
.str-place a { color: var(--str-color-primary); }
.str-place dl { display: grid; grid-template-columns: minmax(5rem, 35%) minmax(0, 1fr); gap: var(--str-space-2) var(--str-space-3); }
.str-place dt { color: var(--str-color-on-surface-variant); }
.str-place dd { margin: 0; }
.str-place code { font-family: var(--str-font-family-mono); font-size: var(--str-text-xs); }
.str-place summary { cursor: pointer; }
.str-place .google-card { margin-top: var(--str-space-2); border-radius: var(--str-radius-sm); }
.str-map-settings { display: flex; flex-direction: column; gap: var(--str-space-3); margin: 0; }
.str-map-settings > * { margin: 0; }
`;

/** Every style of a map, for a document or a shadow root */
export const mapCss = `${leafletCss}${mapLooks}${partLooks}`;

const STYLE_ID = 'stufftr-map-styles';

/** Puts the map's styles where `element` is (a document's head or its shadow root), once */
export function ensureMapStyles(element: Element): void {
  const root = element.getRootNode();
  const place = root instanceof ShadowRoot ? root : element.ownerDocument.head;
  if (place.querySelector(`#${STYLE_ID}`)) return;
  const style = element.ownerDocument.createElement('style');
  style.id = STYLE_ID;
  style.textContent = mapCss;
  place.prepend(style);
}
