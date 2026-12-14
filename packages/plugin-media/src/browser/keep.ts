/**
 * Files kept on the device until the app sends them, the way `<str-media-input defer>` keeps them:
 * photos shrunk to the user's quality, too large ones and those over `maxFiles` left out. For an
 * app with its own picker or drop target, e.g. a chat that sends them encrypted with the message.
 */

import type { MediaPluginConfig } from '../core';
import { compressImage } from './compress';
import { deferFile } from './deferred';
import { DEFAULT_MAX_SIZE, uploadQuality } from './upload';

export interface KeptFiles {
  /** Their local URLs (`deferredFile(url)` gives each back) */
  urls: string[];
  /** Names of the files left out for their size */
  tooLarge: string[];
}

/** Keeps the files; `waiting` are already kept, toward `max` (the field's `maxFiles`, default 10) */
export async function keepFiles(
  files: readonly File[],
  config: MediaPluginConfig = {},
  waiting = 0,
  max = 10
): Promise<KeptFiles> {
  const room = Math.max(0, max - waiting);
  const maxSize = config.maxSize ?? DEFAULT_MAX_SIZE;
  const quality = uploadQuality(config);
  const kept: KeptFiles = { urls: [], tooLarge: [] };
  for (const file of files.slice(0, room)) {
    const shrunk = await compressImage(file, quality);
    if (shrunk.size > maxSize) kept.tooLarge.push(file.name);
    else kept.urls.push(deferFile(shrunk));
  }
  return kept;
}
