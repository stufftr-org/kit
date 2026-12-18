/** Device-local sync preferences (`localStorage`): on/off, enabled parts, and local-only settings */

import { moveLegacyKeys } from '@stufftr/signer';
import type { PartChoices } from '../syncParts';

const ON_KEY = 'stufftr:evolustr-sync';
const PARTS_KEY = 'stufftr:evolustr-sync:parts';
const LOCAL_ONLY_KEY = 'stufftr:evolustr-sync:local-only';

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
  try {
    moveLegacyKeys();
    return JSON.parse(localStorage.getItem(PARTS_KEY) ?? '{}') as PartChoices;
  } catch {
    return {};
  }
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
  try {
    moveLegacyKeys();
    const names: unknown = JSON.parse(localStorage.getItem(LOCAL_ONLY_KEY) ?? '[]');
    return new Set(Array.isArray(names) ? names.filter((n) => typeof n === 'string') : []);
  } catch {
    return new Set();
  }
};

export const saveLocalOnly = (names: ReadonlySet<string>): void => {
  try {
    localStorage.setItem(LOCAL_ONLY_KEY, JSON.stringify([...names]));
  } catch {
    // private mode: the choice holds for this page
  }
};
