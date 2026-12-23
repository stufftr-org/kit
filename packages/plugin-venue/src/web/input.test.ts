// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { venueAt } from '../core';
import './input';

/** The input's private state, driven as the user would */
interface Driven {
  field: unknown;
  value: unknown;
  searchQuery: string;
  searchResults: unknown[];
  updateComplete: Promise<boolean>;
  onGeoValueChanged: (e: CustomEvent<{ value: string }>) => void;
  doSearch: () => Promise<void>;
}

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.innerHTML = '';
});

const input = async (): Promise<Driven> => {
  const created = document.createElement('str-venue-input');
  const element = created as unknown as Driven;
  element.field = { id: 'venue', input: {} };
  document.body.appendChild(created);
  await element.updateComplete;
  return element;
};

describe('<str-venue-input> (review 6472229869)', () => {
  it('a point set on the map has its coordinates, not 0, 0', async () => {
    const element = await input();
    element.onGeoValueChanged(
      new CustomEvent('str-value-changed', { detail: { value: 'u09tvw0f6' } })
    );
    expect(element.value).toEqual(venueAt('u09tvw0f6'));
    expect((element.value as { lat: number }).lat).toBeGreaterThan(48);
  });

  it('drops an older search’s late answer', async () => {
    const element = await input();
    const answers: ((results: unknown[]) => void)[] = [];
    vi.stubGlobal(
      'fetch',
      () =>
        new Promise((resolve) =>
          answers.push((results) => resolve(new Response(JSON.stringify(results))))
        )
    );
    element.searchQuery = 'Paris bar';
    const first = element.doSearch();
    element.searchQuery = 'Prague pub';
    const second = element.doSearch();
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
    answers[1]?.([place('Prague pub', 2), place('Prague pub 2', 3)]);
    await second;
    answers[0]?.([place('Paris bar', 1)]);
    await first;
    expect(element.searchResults).toHaveLength(2);
  });
});
