/** Device-local sync preferences (`localStorage`): on/off, enabled parts, and local-only settings */

import {
  isBoolean,
  isString,
  listOf,
  readStoredJson,
  recordOf,
} from '@stufftr/core/helpers/storedJson';
import { moveLegacyKeys } from '@stufftr/signer';
import type { PartChoices } from '../syncParts';

const ON_KEY = 'stufftr:evolustr-sync';
const PARTS_KEY = 'stufftr:evolustr-sync:parts';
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

export const readChoices = (): PartChoices => {
  moveLegacyKeys();
  return readStoredJson(PARTS_KEY, recordOf(isBoolean), {});
};

export const saveChoices = (choices: PartChoices): void => {
  try {
    localStorage.setItem(PARTS_KEY, JSON.stringify(choices));
  } catch {
    // private mode: the choice holds for this page
  }
};

/** Settings the user keeps on this device */
export const readLocalOnly = (): Set<string> => {
  moveLegacyKeys();
  return new Set(readStoredJson(LOCAL_ONLY_KEY, listOf(isString), []));
};

export const saveLocalOnly = (names: ReadonlySet<string>): void => {
  try {
    localStorage.setItem(LOCAL_ONLY_KEY, JSON.stringify([...names]));
  } catch {
    // private mode: the choice holds for this page
  }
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
