// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import './input';

vi.mock('@stufftr/map/browser', async (original) => ({
  ...(await original<object>()),
  mountMap: () => ({ update: () => {}, destroy: () => {}, ready: Promise.resolve(undefined) }),
}));

afterEach(() => document.body.replaceChildren());

describe('<str-geo-input> (review 6471440531)', () => {
  it('a cleared value clears the pin, the coordinates and the search', async () => {
    const input = document.createElement('str-geo-input');
    input.field = { id: 'place', input: {} } as never;
    document.body.append(input);
    await input.updateComplete;
    const map = input.shadowRoot?.querySelector('str-map');
    input.value = 'u09tvw0f6';
    await input.updateComplete;
    expect(map?.point?.lat).toBeCloseTo(48.86, 1);
    map?.state.setQuery('Paris');
    input.value = null;
    await input.updateComplete;
    expect(map?.point).toBeNull();
    expect(map?.state.get().query).toBe('');
  });

  it('moves the map to each value set from outside, not only the first (#727)', async () => {
    const input = document.createElement('str-geo-input');
    // `defaultZoom` is for a map without a value
    input.field = { id: 'place', input: { defaultZoom: 3 } } as never;
    input.value = 'u2fkbn';
    document.body.append(input);
    await input.updateComplete;
    const target = () => input.shadowRoot?.querySelector('str-map')?.state.get().target?.view;
    // A picked venue: its exact point, close enough to see the houses around it
    Object.assign(input, { value: 'w4rqnz', point: { lat: 13.7234, lon: 100.5712 } });
    await input.updateComplete;
    expect(target()).toMatchObject({ lat: 13.7234, lon: 100.5712, zoom: 16 });
    // Another one in the same geohash
    input.point = { lat: 13.7244, lon: 100.5702 };
    await input.updateComplete;
    expect(target()).toMatchObject({ lat: 13.7244, lon: 100.5702 });
    // A city from further away
    Object.assign(input, { value: 'u09t', point: null });
    await input.updateComplete;
    expect(target()?.zoom).toBe(11);
    expect(target()?.lat).toBeCloseTo(48.8, 0);
  });
});
