// @vitest-environment happy-dom
import { expect, it, vi } from 'vitest';
import { createMapStore } from '../mapStore';
import { createLeafletMap } from './leafletMap';

vi.mock('./background', () => ({ addBackground: () => () => {} }));

it('shows its centre once it gets a size, when it started hidden in a tab (#925)', () => {
  let resized = () => {};
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(callback: () => void) {
        resized = callback;
      }
      observe() {}
      disconnect() {}
    }
  );
  const size = { width: 0, height: 0 };
  const container = document.createElement('div');
  Object.defineProperty(container, 'clientWidth', { get: () => size.width });
  Object.defineProperty(container, 'clientHeight', { get: () => size.height });
  document.body.append(container);

  const store = createMapStore({ view: { lat: 50.085, lon: 14.43, zoom: 12 } });
  const { map, destroy } = createLeafletMap(container, store, {});
  Object.assign(size, { width: 800, height: 400 });
  resized();

  expect(map.getCenter().lat).toBeCloseTo(50.085, 2);
  expect(map.getCenter().lng).toBeCloseTo(14.43, 2);
  destroy();
  vi.unstubAllGlobals();
});
