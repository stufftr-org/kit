/**
 * @stufftr/local/browser - "On Wi-Fi only" (upload later, #282, #721), on this device
 *
 * One setting for every place that offers it: a post's ▾ menu, a photo field's checkbox and the
 * text's "Add media". On: a file is prepared now and uploaded on Wi-Fi or when the user asks
 * (`@stufftr/plugin-media/browser`'s `prepareUploadLater`). Kept in `localStorage` at
 * `stufftr:upload-later`; without storage it is off and not remembered.
 */

import { moveLegacyKeys } from '@stufftr/signer';

const KEY = 'stufftr:upload-later';
/** Fired on `window` when the setting changes in this tab */
export const UPLOAD_LATER_EVENT = 'stufftr:upload-later';

/** Whether the user chose to upload later */
export function prefersUploadLater(): boolean {
  try {
    moveLegacyKeys();
    return globalThis.localStorage?.getItem(KEY) === '1';
  } catch {
    return false; // Blocked storage
  }
}

/** Remembers the choice and tells the places that show it; false when storage refused it */
export function rememberUploadLater(on: boolean): boolean {
  try {
    globalThis.localStorage.setItem(KEY, on ? '1' : '0');
  } catch {
    return false;
  }
  globalThis.dispatchEvent?.(new Event(UPLOAD_LATER_EVENT));
  return true;
}
