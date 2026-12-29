/**
 * What the user can choose about stored data, for any UI (ADR-0033): the registered data under a
 * path as rows, each with where it is now and may go, and the changes a row offers.
 */

import {
  isUnder,
  type StoreChoice,
  type StoreRef,
  storeRoot,
  withPlace,
} from '@stufftr/core/helpers/stores';
import { chooseStore, readStoreChoices, saveStoreChoices, withStoreChoice } from './storeChoices';
import { presetChoices, type StorePresetName } from './storePreset';
import { maxPlaceOf, placesOf, type RegisteredStores, registeredStores } from './storeRegistry';

export interface StoreRow {
  ref: StoreRef;
  label: string;
  places: StoreChoice;
  /** It may be shared with a group; `perMember`: each has their own, so others' can be seen too */
  canShare: boolean;
  perMember: boolean;
  /** A key or password, and what reads it, as the user calls it */
  secret: boolean;
  readers: readonly string[];
  /** How many paths below have a choice of their own */
  apart: number;
}

export interface StoreGroup {
  id: string;
  label: string;
  rows: StoreRow[];
}

const rowsOf = (
  { stores, readerLabels, applies, sharing }: RegisteredStores,
  path: string
): StoreRow[] =>
  Object.entries(stores.data).flatMap(([data, spec]) => {
    const ref = { path, data };
    const max = maxPlaceOf(ref);
    if (max === 'device' || applies?.(ref) === false) return [];
    const apart = Object.entries(readStoreChoices()).filter(
      ([at, of]) => at !== path && isUnder(at, path) && of[data]
    ).length;
    return {
      ref,
      label: spec.label,
      places: placesOf(ref),
      canShare: max !== 'private' && (sharing?.(ref) ?? true),
      perMember: spec.by === 'member',
      secret: spec.secret === true,
      readers: (spec.readers ?? []).map((id) => readerLabels?.[id] ?? id),
      apart,
    };
  });

/** The registered data under `of` (a path; '' all), or what holds it (one chat's, one service's) */
export const storeGroups = (of = ''): StoreGroup[] =>
  registeredStores().flatMap((registered) => {
    const root = storeRoot(registered.stores.path);
    if (!isUnder(root, of) && !isUnder(of, root)) return [];
    const rows = rowsOf(registered, isUnder(of, root) ? of : root);
    return rows.length > 0 ? [{ id: registered.id, label: registered.label, rows }] : [];
  });

/** The user's own copy: on this device only, or on all of theirs; what is shared stays so */
export function chooseOwnPlace(ref: StoreRef, place: 'device' | 'private'): void {
  const { write, read } = placesOf(ref);
  const own = (places: StoreChoice['write']) =>
    withPlace(withPlace(places, 'device', place === 'device'), 'private', place === 'private');
  chooseStore(ref, { write: own(write), read: own(read) });
}

/** Shares the user's own with a group (`write`), or shows them the others' (`read`) */
export function chooseSharing(ref: StoreRef, what: 'write' | 'read', isOn: boolean): void {
  const places = placesOf(ref);
  chooseStore(ref, { ...places, [what]: withPlace(places[what], 'community', isOn) });
}

/** Everything under `ref`'s path follows it again */
export function followAbove(ref: StoreRef): void {
  let choices = readStoreChoices();
  for (const path of Object.keys(choices)) {
    if (path !== ref.path && isUnder(path, ref.path)) {
      choices = withStoreChoice(choices, { path, data: ref.data }, undefined);
    }
  }
  saveStoreChoices(choices);
}

/** Nothing, everything except texts, or everything to the user's own devices */
export const choosePreset = (preset: StorePresetName): void =>
  saveStoreChoices(presetChoices(preset, registeredStores(), readStoreChoices()));
