/** Test mode, remembered for the browser tab, so a reload doesn't silently publish for real */

import { moveLegacyKeys } from '@stufftr/signer';

const STORAGE_KEY = 'stufftr-manifest-creator-test-mode';

export const readTestMode = (): boolean => {
  try {
    moveLegacyKeys(sessionStorage);
    return sessionStorage.getItem(STORAGE_KEY) === '1';
  } catch {
    return false;
  }
};

export const storeTestMode = (on: boolean) => {
  try {
    sessionStorage.setItem(STORAGE_KEY, on ? '1' : '0');
  } catch {
    // Ignore storage errors
  }
};
