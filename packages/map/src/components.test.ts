import { getComponent } from '@stufftr/plugins/components';
import { describe, expect, it, vi } from 'vitest';
import type { MapSource } from './mapSource';
import './components';

const fetchEvents = vi.hoisted(() => vi.fn(async () => []));
vi.mock('@stufftr/signer', () => ({ fetchEvents }));

const properties = (input: Record<string, unknown>) =>
  getComponent('str-map')?.properties?.(input, { id: 'map' }) ?? {};

describe('str-map on dashboards', () => {
  it('makes the sources its inputs name, the same ones for the same inputs', async () => {
    const input = {
      postType: `30078:${'a'.repeat(64)}:stufftr:venue-review-v1`,
      osm: ['["amenity"="pub"]'],
      zoom: 5,
    };
    const { sources, ...rest } = properties(input);
    expect(rest).toEqual({ zoom: 5 });
    expect((sources as MapSource[]).map((s) => s.id)).toEqual(['posts', 'osm']);
    expect(properties({ ...input, zoom: 6 }).sources).toBe(sources);
    await (sources as MapSource[])[0]?.query({
      bounds: { north: 1, south: 0, east: 1, west: 0 },
      zoom: 10,
      signal: new AbortController().signal,
    });
    expect(fetchEvents).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({ '#l': ['venue-review-v1'], kinds: [1, 34259] }),
      ]),
      undefined,
      expect.anything()
    );
  });

  it('shows posts only when asked for', () => {
    expect(properties({}).sources).toEqual([]);
    expect(properties({ posts: true }).sources).toHaveLength(1);
  });
});
