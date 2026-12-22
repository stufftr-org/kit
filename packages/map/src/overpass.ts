/**
 * @stufftr/map - Asking Overpass (OpenStreetMap's query servers)
 *
 * Tries the servers in order, an overloaded one twice. No browser needed: a page's own server can
 * use it to answer for all its users from one cache (`overpassSource({ proxyUrl })`).
 */

import type { Result } from '@stufftr/core/helpers/result';
import { fail } from '@stufftr/core/helpers/result';
import { mapConfig } from './mapConfig';

export interface OverpassElement {
  type: 'node' | 'way' | 'relation';
  id: number;
  lat?: number;
  lon?: number;
  /** A way's or relation's middle (`out center`) */
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
}

export interface OverpassOptions {
  /** Default `mapConfig().overpassUrls` */
  urls?: readonly string[];
  /** For each server (ms); default 30 s */
  timeoutMs?: number;
  /** For all of them (ms); default 45 s */
  totalMs?: number;
  /** Before asking an overloaded server again (ms); default 1.5–3 s */
  retryMs?: number;
  /** Extra headers, e.g. a server's `User-Agent` naming the app */
  headers?: Record<string, string>;
  signal?: AbortSignal;
  fetchFn?: typeof fetch;
}

type Attempt = { elements: OverpassElement[] } | 'overloaded' | 'failed';

const wait = (ms: number, signal: AbortSignal): Promise<void> =>
  new Promise((resolve) => {
    if (signal.aborted) return resolve();
    const done = () => {
      clearTimeout(timer);
      signal.removeEventListener('abort', done);
      resolve();
    };
    const timer = setTimeout(done, ms);
    signal.addEventListener('abort', done);
  });

/** The elements of an answer; undefined when it isn't one */
export const overpassElements = (data: unknown): OverpassElement[] | undefined => {
  const elements = (data as { elements?: unknown } | null)?.elements;
  return Array.isArray(elements) ? (elements as OverpassElement[]) : undefined;
};

/** What Overpass answers to a query (Overpass QL, with `[out:json]`) */
export async function queryOverpass(
  query: string,
  options: OverpassOptions = {}
): Promise<Result<OverpassElement[]>> {
  const { urls = mapConfig().overpassUrls, timeoutMs = 30_000, totalMs = 45_000 } = options;
  const { retryMs = 1500 + Math.random() * 1500, headers, signal, fetchFn = fetch } = options;
  const deadline = AbortSignal.any([AbortSignal.timeout(totalMs), ...(signal ? [signal] : [])]);

  const attempt = async (url: string): Promise<Attempt> => {
    try {
      const response = await fetchFn(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', ...headers },
        body: `data=${encodeURIComponent(query)}`,
        signal: AbortSignal.any([deadline, AbortSignal.timeout(timeoutMs)]),
      });
      if (!response.ok) {
        return response.status === 429 || response.status >= 500 ? 'overloaded' : 'failed';
      }
      const elements = overpassElements(await response.json());
      return elements ? { elements } : 'failed';
    } catch {
      return 'failed';
    }
  };

  for (const url of urls) {
    if (deadline.aborted) break;
    const first = await attempt(url);
    if (first === 'overloaded') await wait(retryMs, deadline);
    const answer = first === 'overloaded' && !deadline.aborted ? await attempt(url) : first;
    if (typeof answer === 'object') return { success: true, data: answer.elements };
  }
  return fail(signal?.aborted ? 'Cancelled' : 'No Overpass server answered');
}
