// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import './input';

/** The input's private state, driven as the user and a post would */
interface Driven {
  field: unknown;
  value?: string;
  updateComplete: Promise<boolean>;
  shadowRoot: ShadowRoot | null;
  coords: unknown;
  searchQuery: string;
  searchResults: unknown[];
  handleSearch: () => Promise<void>;
}

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.innerHTML = '';
});

const input = async (): Promise<Driven> => {
  const created = document.createElement('str-geo-input');
  const element = created as unknown as Driven;
  element.field = { id: 'place', input: {} };
  document.body.appendChild(created);
  await element.updateComplete;
  return element;
};

describe('<str-geo-input> (review 6471440531)', () => {
  it('a cleared value clears the pin and coordinates', async () => {
    const element = await input();
    element.value = 'u09tvw0f6';
    await element.updateComplete;
    expect(element.coords).not.toBeNull();
    element.value = undefined;
    await element.updateComplete;
    expect(element.coords).toBeNull();
    expect(element.shadowRoot?.querySelector('.leaflet-marker-icon')).toBeNull();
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
    element.searchQuery = 'Paris';
    const first = element.handleSearch();
    element.searchQuery = 'Prague';
    const second = element.handleSearch();
    const place = (name: string) => ({ name, display_name: name, lat: '50', lon: '14' });
    answers[1]?.([place('Prague'), place('Prague 2')]);
    await second;
    answers[0]?.([place('Paris')]);
    await first;
    expect(element.searchResults).toHaveLength(2);
    expect(element.searchQuery).toBe('Prague');
  });
});
