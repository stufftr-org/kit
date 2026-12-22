/**
 * @stufftr/map - Answers for areas, kept while the page is open
 *
 * A request covers a little more than the view, rounded, so moving around in it asks nothing
 * again; the same area asked twice at once is one request; an old answer is used when the server
 * doesn't give a new one.
 */

import { boundsContain, type GeoBounds, padBounds } from '@stufftr/core/helpers/geoArea';
import type { Result } from '@stufftr/core/helpers/result';

const FRESH_MS = 60 * 60 * 1000;
const STALE_MS = 24 * FRESH_MS;
const MAX_AREAS = 50;

interface Area<T> {
  bounds: GeoBounds;
  at: number;
  data: T;
}

export interface AreaCacheOptions {
  freshMs?: number;
  staleMs?: number;
  now?: () => number;
}

export type AreaCache<T> = (
  bounds: GeoBounds,
  load: (area: GeoBounds) => Promise<Result<T>>
) => Promise<Result<T>>;

export function createAreaCache<T>({
  freshMs = FRESH_MS,
  staleMs = STALE_MS,
  now = Date.now,
}: AreaCacheOptions = {}): AreaCache<T> {
  let areas: readonly Area<T>[] = [];
  const running = new Map<GeoBounds, Promise<Result<T>>>();

  const known = (bounds: GeoBounds, maxAge: number): Area<T> | undefined =>
    areas.find((area) => now() - area.at < maxAge && boundsContain(area.bounds, bounds));

  return async (bounds, load) => {
    const fresh = known(bounds, freshMs);
    if (fresh) return { success: true, data: fresh.data };
    const same = [...running].find(([area]) => boundsContain(area, bounds));
    if (same) return same[1];

    const area = padBounds(bounds);
    const request = load(area).then((answer): Result<T> => {
      if (answer.success) {
        areas = [{ bounds: area, at: now(), data: answer.data }, ...areas].slice(0, MAX_AREAS);
        return answer;
      }
      const old = known(bounds, staleMs);
      return old ? { success: true, data: old.data } : answer;
    });
    running.set(area, request);
    try {
      return await request;
    } finally {
      running.delete(area);
    }
  };
}
