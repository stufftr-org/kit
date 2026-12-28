/** What a file added to a post waits for, by what the post offers and the user chose */

import { prefersEncryptedFiles, prefersUploadLater } from '@stufftr/local/browser';
import type { MediaPluginConfig } from '../core';

/** What the post offers (`FieldActionContext`) */
export interface WaitOffers {
  /** "On Wi-Fi only" (#721) */
  uploadLater?: boolean;
  /** "Encrypt, for a private space" (#790) */
  encryptFiles?: boolean;
  /** Its draft can be saved: files stay on the device until it is published (#980) */
  drafts?: boolean;
}

/**
 * Wi-Fi, or its post being published; undefined: nothing, it's uploaded now. With both chosen Wi-Fi:
 * in a private space every waiting file is encrypted and uploaded when publishing anyway
 */
export function waitsFor(
  offers: WaitOffers,
  config: MediaPluginConfig
): 'wifi' | 'publish' | undefined {
  if (config.uploadLater === false) return undefined;
  if (offers.uploadLater && prefersUploadLater()) return 'wifi';
  return offers.drafts || (offers.encryptFiles && prefersEncryptedFiles()) ? 'publish' : undefined;
}
