/** Reading a file by its address, without telling the server which page or user asks */

import { blossomFallbacks } from '@stufftr/core/nostr/blossom';
import { dryRunFile } from './dryRunFiles';

const download = async (url: string): Promise<Blob | undefined> => {
  const response = await fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer' }).catch(
    () => undefined
  );
  return response?.ok ? response.blob() : undefined;
};

/**
 * The file at a URL: the one test mode kept on the device, else from its server, else (by its
 * hash) from `others`, asked only then, e.g. its author's other servers. Undefined when none has it
 */
export async function fetchBlob(
  url: string,
  others: () => Promise<readonly string[]> = async () => []
): Promise<Blob | undefined> {
  const address = url.split('#')[0] ?? url;
  const found = (await dryRunFile(address)) ?? (await download(address));
  if (found) return found;
  for (const other of blossomFallbacks(address, await others())) {
    const file = await download(other);
    if (file) return file;
  }
  return undefined;
}
