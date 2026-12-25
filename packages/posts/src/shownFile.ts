/**
 * What to draw a photo or video from. Most are drawn from their own URL; one that isn't readable
 * there, a file test mode kept on the device (#827), is loaded first and drawn from an object URL.
 */

import { fetchBlob, fetchBlossomServers, isDryRunFile } from '@stufftr/signer';

// Module state: object URLs of the files loaded, by their URL, oldest first
const shown = new Map<string, string>();
const loading = new Map<string, Promise<string>>();
const KEEP = 100;

const keep = (url: string, objectUrl: string): string => {
  shown.set(url, objectUrl);
  const [oldest] = shown;
  if (shown.size > KEEP && oldest) {
    shown.delete(oldest[0]);
    if (oldest[1] !== oldest[0]) URL.revokeObjectURL(oldest[1]);
  }
  return objectUrl;
};

/** The address to draw a file from, once known: undefined while it has to be loaded first */
export const shownUrl = (url: string): string | undefined =>
  shown.get(url) ?? (isDryRunFile(url) ? undefined : url);

const load = async (url: string, author: string | undefined): Promise<string> => {
  const servers = async () => (author ? fetchBlossomServers(author) : []);
  const file = await fetchBlob(url, servers).catch(() => undefined);
  // Not found: its own URL, so it shows as a broken picture with its description
  return keep(url, file ? URL.createObjectURL(file) : url);
};

/** Loads a file `shownUrl` doesn't know yet, once; the address to draw it from */
export function loadShownUrl(url: string, author?: string): Promise<string> {
  const known = shownUrl(url);
  if (known) return Promise.resolve(known);
  const running = loading.get(url) ?? load(url, author).finally(() => loading.delete(url));
  loading.set(url, running);
  return running;
}
