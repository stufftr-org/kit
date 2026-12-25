// @vitest-environment happy-dom
import L from 'leaflet';
import { afterEach, expect, it, vi } from 'vitest';
import { addVectorTiles } from './vectorTiles';

afterEach(() => document.body.replaceChildren());

it('leaves a map usable and removable where vector tiles cannot be drawn (#727)', () => {
  const box = document.body.appendChild(document.createElement('div'));
  const map = L.map(box).setView([50, 14], 13);
  // No WebGL here, as in a browser that has it blocked
  expect(() =>
    addVectorTiles(map, {
      style: 'https://tiles.example/style',
      locale: 'en',
      attribution: undefined,
      onError: vi.fn(),
    })
  ).toThrow();
  const left: L.Layer[] = [];
  map.eachLayer((layer) => left.push(layer));
  expect(left).toEqual([]);
  expect(box.querySelector('.leaflet-gl-layer')).toBeNull();
  expect(() => map.setView([51, 15], 10, { animate: false })).not.toThrow();
  expect(() => map.remove()).not.toThrow();
});
