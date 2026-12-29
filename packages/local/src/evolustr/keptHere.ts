/**
 * Keys that stay on this device: those the user kept here before choices were by path, and those
 * another account of this device keeps here. A later account's sync doesn't take them along; it
 * may choose otherwise.
 */

import type { StoreChoices, StoreRef } from '@stufftr/core/helpers/stores';
import { chooseStore, readStoreChoices, setStoreAccount } from '../storeChoices';
import { refOfSetting, storeDataOf } from '../storeRegistry';
import { readLocalOnly } from './syncPrefs';

const keepHere = (ref: StoreRef): void => {
  if (readStoreChoices()[ref.path]?.[ref.data]) return;
  chooseStore(ref, { write: ['device'], read: ['device'] });
};

/** Chosen so now: names a package registered; others wait until theirs does */
export function keepLocalOnly(): void {
  for (const name of readLocalOnly()) {
    const ref = refOfSetting(name);
    if (ref) keepHere(ref);
  }
}

const secretsHere = (choices: StoreChoices): StoreRef[] =>
  Object.entries(choices).flatMap(([path, of]) =>
    Object.entries(of).flatMap(([data, { write }]) =>
      storeDataOf({ path, data })?.secret && !write.includes('private') ? [{ path, data }] : []
    )
  );

/** `pubkey`'s choices count from now on */
export function switchStoreAccount(pubkey: string): void {
  const before = readStoreChoices();
  setStoreAccount(pubkey);
  for (const ref of secretsHere(before)) keepHere(ref);
  keepLocalOnly();
}
