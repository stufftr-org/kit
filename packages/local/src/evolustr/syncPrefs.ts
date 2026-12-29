/** Device-local sync preferences (`localStorage`): on/off, and whose copy it holds */

import { isString, listOf, readStoredJson } from '@stufftr/core/helpers/storedJson';
import { moveLegacyKeys } from '@stufftr/signer';

const ON_KEY = 'stufftr:evolustr-sync';
const LOCAL_ONLY_KEY = 'stufftr:evolustr-sync:local-only';
const COPY_OWNER_KEY = 'stufftr:evolustr-sync:copy-of';

/** The user's choice on this device: on, off, or not made */
export const remembered = (): boolean | undefined => {
  try {
    moveLegacyKeys();
    const value = localStorage.getItem(ON_KEY);
    return value === null ? undefined : value === '1';
  } catch {
    return undefined;
  }
};

export const remember = (on: boolean): void => {
  try {
    localStorage.setItem(ON_KEY, on ? '1' : '0');
  } catch {
    // private mode: asked again next time
  }
};

/** Settings the user kept on this device before choices were by path: they stay here (ADR-0033) */
export const readLocalOnly = (): Set<string> => {
  moveLegacyKeys();
  return new Set(readStoredJson(LOCAL_ONLY_KEY, listOf(isString), []));
};

/** Whose synced settings this device's copy holds */
export const copyOwner = (): string | undefined => {
  try {
    return localStorage.getItem(COPY_OWNER_KEY) ?? undefined;
  } catch {
    return undefined;
  }
};

export const saveCopyOwner = (pubkey: string): void => {
  try {
    localStorage.setItem(COPY_OWNER_KEY, pubkey);
  } catch {
    // private mode: no copy either
  }
};
