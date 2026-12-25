/** Uploading the files of test mode (`dryRunFiles`) once an event linking them is really published */

import { blossomUploadAuth } from '@stufftr/core/nostr/blossom';
import type { NostrTag } from '@stufftr/core/nostr/event';
import { dryRunFile, dryRunFilesIn, removeDryRunFiles } from './dryRunFiles';
import { getPublicKey, signEvent } from './index';
import { uploadBlossom, withRetries } from './upload';

const AUTH_SECONDS = 10 * 60;

/**
 * Uploads the files kept in test mode that `event` links, signing for each, and forgets them;
 * throws when one couldn't be uploaded, so nothing is published with a dead link
 */
export async function uploadDryRunFilesOf(event: unknown): Promise<void> {
  for (const file of dryRunFilesIn(event)) {
    const blob = await dryRunFile(file.url);
    if (!blob) throw new Error("A photo of this test post isn't on this device anymore");
    const expiration = Math.floor(Date.now() / 1000) + AUTH_SECONDS;
    const template = blossomUploadAuth({ sha256: file.sha256, expiration });
    const auth = await signEvent({
      ...template,
      tags: template.tags as NostrTag[],
      pubkey: await getPublicKey(),
    });
    const typed = blob.type === file.type ? blob : new Blob([blob], { type: file.type });
    await withRetries(() =>
      uploadBlossom(typed, file.server, file.sha256, auth, { ignoreDryRun: true })
    );
    await removeDryRunFiles([file]);
  }
}
