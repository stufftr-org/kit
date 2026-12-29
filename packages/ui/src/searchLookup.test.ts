import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { type BoxSearch, type SearchState, searchLookup, searchRows } from './searchLookup';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

it('gives what each search found, first what is near, and drops an older lookup', async () => {
  const people: BoxSearch = {
    id: 'people',
    label: 'People',
    near: async () => [{ id: 'eva', label: 'Eva', mark: 'Following' }],
    search: async (query) => [
      { id: 'eva', label: 'Eva' },
      { id: query, label: query },
    ],
  };
  const broken: BoxSearch = {
    id: 'x',
    label: 'X',
    search: () => Promise.reject(new Error('down')),
  };
  const states: SearchState[] = [];
  const { lookUp, stop } = searchLookup((state) => states.push(state));
  const rows = () =>
    searchRows([people, broken], states.at(-1) as SearchState).map(({ result, mark }) => [
      result.id,
      mark,
    ]);

  lookUp([people, broken], 'ota');
  await vi.advanceTimersByTimeAsync(100);
  expect(rows()).toEqual([['eva', 'Following']]);
  lookUp([people, broken], 'otakar');
  await vi.advanceTimersByTimeAsync(1000);
  expect(rows()).toEqual([
    ['eva', 'Following'],
    ['otakar', 'People'],
  ]);
  expect(states.at(-1)).toMatchObject({ waiting: 0, error: 'down' });

  const told = states.length;
  lookUp([people], 'late');
  stop();
  await vi.advanceTimersByTimeAsync(1000);
  expect(states).toHaveLength(told + 1);
});
