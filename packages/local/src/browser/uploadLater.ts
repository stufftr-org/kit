/**
 * @stufftr/local/browser - "On Wi-Fi only" (upload later, #282, #721), on this device
 *
 * One setting for every place that offers it: a post's ▾ menu, a photo field's checkbox and the
 * text's "Add media". On: a file is prepared now and uploaded on Wi-Fi or when the user asks
 * (`@stufftr/plugin-media/browser`'s `prepareUploadLater`). Kept in `localStorage` at
 * `stufftr:upload-later`; without storage it is off and not remembered.
 *
 * Beside it, at `stufftr:encrypt-files`: files wait until their post is published, and are uploaded
 * encrypted when it goes to a private space (#790).
 */

import { moveLegacyKeys } from '@stufftr/signer';

const KEY = 'stufftr:upload-later';
const ENCRYPT_KEY = 'stufftr:encrypt-files';
/** Fired on `window` when one of the two settings changes in this tab */
export const UPLOAD_LATER_EVENT = 'stufftr:upload-later';

const isOn = (key: string): boolean => {
  try {
    moveLegacyKeys();
    return globalThis.localStorage?.getItem(key) === '1';
  } catch {
    return false; // Blocked storage
  }
};

const remember = (key: string, on: boolean): boolean => {
  try {
    globalThis.localStorage.setItem(key, on ? '1' : '0');
  } catch {
    return false;
  }
  globalThis.dispatchEvent?.(new Event(UPLOAD_LATER_EVENT));
  return true;
};

/** Whether the user chose to upload later */
export const prefersUploadLater = (): boolean => isOn(KEY);

/** Remembers the choice and tells the places that show it; false when storage refused it */
export const rememberUploadLater = (on: boolean): boolean => remember(KEY, on);

/** Whether the user chose to encrypt files of posts for a private space */
export const prefersEncryptedFiles = (): boolean => isOn(ENCRYPT_KEY);

/** Remembers that choice, as `rememberUploadLater` does */
export const rememberEncryptedFiles = (on: boolean): boolean => remember(ENCRYPT_KEY, on);
