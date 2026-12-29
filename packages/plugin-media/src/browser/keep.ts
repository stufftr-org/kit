/**
 * Files kept on the device until what they belong to is sent, as a post's are (`prepareUploadLater`):
 * photos shrunk to the user's quality, too large ones and those over `maxFiles` left out. For an
 * app with its own picker or drop target, e.g. a chat that sends them encrypted with the message.
 */

import type { MediaFileInfo } from '@stufftr/core/nostr/imeta';
import type { MediaPluginConfig } from '../core';
import { compressImage } from './compress';
import { DEFAULT_MAX_SIZE, uploadQuality } from './upload';
import { prepareUploadLater } from './uploadLater';

export interface KeptFiles {
  /** What was kept, in order: `url` is its address until it is sent (`deferredUpload(url)`) */
  kept: MediaFileInfo[];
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
  const result: KeptFiles = { kept: [], tooLarge: [] };
  for (const file of files.slice(0, room)) {
    const shrunk = await compressImage(file, quality);
    if (shrunk.size > maxSize) result.tooLarge.push(file.name);
    else result.kept.push(await prepareUploadLater(shrunk, config, { atPublish: true }));
  }
  return result;
}
