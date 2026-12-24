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
});
