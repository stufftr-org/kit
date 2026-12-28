// @vitest-environment happy-dom
import { configureMap, DEFAULT_MAP_CONFIG } from '@stufftr/map';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { VenueData } from '../core';
import './input';

vi.mock('@stufftr/map/browser', async (original) => ({
  ...(await original<object>()),
  mountMap: () => ({ update: () => {}, destroy: () => {}, ready: Promise.resolve(undefined) }),
}));

const asked = vi.fn(async (_url: string | URL | Request) => Response.json([]));

const show = async () => {
  const input = document.createElement('str-venue-input');
  document.body.append(input);
  await input.updateComplete;
  const values: (VenueData | null)[] = [];
  input.addEventListener('str-value-changed', (e) => values.push((e as CustomEvent).detail.value));
  const box = input.shadowRoot?.querySelector<HTMLInputElement>('.search-input');
  if (!box) throw new Error('no search box');
  const type = (text: string) => {
    box.value = text;
    box.dispatchEvent(new Event('input'));
    vi.advanceTimersByTime(1000);
  };
  return { input, box, type, values };
};

const toggleMap = (input: HTMLElement, open: boolean) =>
  input.shadowRoot
    ?.querySelector('str-disclosure')
    ?.dispatchEvent(new CustomEvent('str-toggle', { detail: { open } }));

beforeEach(() => {
  vi.useFakeTimers();
  // Image tiles: vector ones load late and need WebGL, which isn't here (#727)
  configureMap({ tiles: { url: 'https://tiles.example/{z}/{x}/{y}.png' } });
  vi.stubGlobal('fetch', asked);
  asked.mockClear();
});
afterEach(() => {
  document.body.replaceChildren();
  configureMap({ nominatimAsYouType: false, tiles: DEFAULT_MAP_CONFIG.tiles });
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('<str-venue-input>', () => {
  it("reads the address of a venue's page as a venue, e.g. from Add on the page", async () => {
    const page = `30818:${'a'.repeat(64)}:bar-venue`;
    const { input } = await show();
    input.value = [page] as never;
    await input.updateComplete;
    expect(input.value).toEqual({ wikiEntity: { pubkey: 'a'.repeat(64), dTag: 'bar-venue' } });
  });

  it('asks the public Nominatim on Enter, not while typing', async () => {
    const { box, type } = await show();
    type('u fleku');
    expect(asked).not.toHaveBeenCalled();
    box.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', cancelable: true }));
    await vi.waitFor(() => expect(asked).toHaveBeenCalled());
    expect(String(asked.mock.calls[0]?.[0])).toContain('nominatim');
  });

  it('searches while typing on a server that allows it', async () => {
    configureMap({ nominatimAsYouType: true });
    const { type } = await show();
    type('u fleku');
    await vi.waitFor(() => expect(asked).toHaveBeenCalled());
  });

  it('keeps the point clicked on the map, not 0, 0', async () => {
    const { input, values } = await show();
    toggleMap(input, true);
    await input.updateComplete;
    input.shadowRoot
      ?.querySelector('str-geo-input')
      ?.dispatchEvent(new CustomEvent('str-value-changed', { detail: { value: 'u2fkbh' } }));
    expect(values[0]?.geohash).toBe('u2fkbh');
    expect(values[0]?.lat).toBeCloseTo(50.08, 1);
    expect(values[0]?.lon).toBeCloseTo(14.42, 1);
  });

  it('has the map folded until there is a place, or a search found none', async () => {
    const { input, box, type } = await show();
    const map = () => input.shadowRoot?.querySelector('str-geo-input');
    expect(map()).toBeNull();
    type('nowhere');
    box.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', cancelable: true }));
    await vi.waitFor(() => expect(map()).not.toBeNull());
    const other = (await show()).input;
    other.value = { geohash: 'u2fkbh', lat: 50.08, lon: 14.42 };
    await other.updateComplete;
    expect(other.shadowRoot?.querySelector('str-geo-input')).not.toBeNull();
    toggleMap(other, false);
    await other.updateComplete;
    expect(other.shadowRoot?.querySelector('str-geo-input')).toBeNull();
  });

  it('drops an older search’s late answer (review 6472229869)', async () => {
    const { input, box, type } = await show();
    const answers: ((results: unknown[]) => void)[] = [];
    asked.mockImplementation(
      () => new Promise((resolve) => answers.push((found) => resolve(Response.json(found))))
    );
    const enter = () =>
      box.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', cancelable: true }));
    const place = (name: string, id: number) => ({
      place_id: id,
      osm_id: id,
      osm_type: 'node',
      name,
      display_name: name,
      lat: '50',
      lon: '14',
      class: 'amenity',
      type: 'pub',
    });
    type('Paris bar');
    enter();
    await vi.waitFor(() => expect(answers).toHaveLength(1));
    type('Prague pub');
    enter();
    await vi.waitFor(() => expect(answers).toHaveLength(2));
    const names = () => input.shadowRoot?.textContent ?? '';
    answers[1]?.([place('Prague pub', 2)]);
    answers[0]?.([place('Paris bar', 1)]);
    await vi.waitFor(() => expect(names()).toContain('Prague pub'));
    expect(names()).not.toContain('Paris bar');
    asked.mockImplementation(async () => Response.json([]));
  });

  it('gives the map the exact point of a picked place, none for one set on the map (#727)', async () => {
    const { input } = await show();
    const point = () => input.shadowRoot?.querySelector('str-geo-input')?.point;
    const venue = { geohash: 'w4rqnz', lat: 13.7234, lon: 100.5712 };
    input.value = { ...venue, osmType: 'node', osmId: '1', name: 'Blueprint' };
    await input.updateComplete;
    expect(point()).toEqual({ lat: 13.7234, lon: 100.5712 });
    input.value = venue;
    await input.updateComplete;
    expect(point()).toBeNull();
  });

  it('searches for the place the post names only when asked, and picks none itself (#746)', async () => {
    const { input, values } = await show();
    input.field = { id: 'location', input: { searchFrom: 'place' } } as never;
    const button = () => input.shadowRoot?.querySelector<HTMLButtonElement>('.find-named');
    input.formData = { place: 'https://maps.example/x' };
    await input.updateComplete;
    expect(button()).toBeNull();
    input.formData = { place: 'Subzero Prague' };
    await input.updateComplete;
    expect(button()?.textContent).toBe('Find “Subzero Prague”');
    vi.advanceTimersByTime(5000);
    expect(asked).not.toHaveBeenCalled();
    button()?.click();
    await vi.waitFor(() => expect(asked).toHaveBeenCalled());
    expect(String(asked.mock.calls[0]?.[0])).toContain('Subzero');
    await vi.waitFor(() =>
      expect(input.shadowRoot?.textContent).toContain('Nothing found. Try the name with its city.')
    );
    expect(values).toEqual([]);
  });
});
