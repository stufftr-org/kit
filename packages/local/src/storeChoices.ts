/**
 * The user's choices where their data is kept (ADR-0033): one list per account on each device,
 * by path and sort of data; the most specific path wins (`@stufftr/core/helpers/stores`). Sync
 * shows it to the user's other devices, which keep their own.
 */

import { isObject } from '@stufftr/core/helpers/json';
import { readStoredJson, type StoredAs } from '@stufftr/core/helpers/storedJson';
import {
  isStorePlace,
  type StoreChoice,
  type StoreChoices,
  type StoreRef,
} from '@stufftr/core/helpers/stores';

const CHOICES_KEY = 'stufftr:store-choices:';
const ACCOUNT_KEY = 'stufftr:store-choices-of';

const asChoice = (value: unknown): StoreChoice | undefined => {
  if (!isObject(value) || !Array.isArray(value.write) || !Array.isArray(value.read)) return;
  const [write, read] = [value.write.filter(isStorePlace), value.read.filter(isStorePlace)];
  return write.length > 0 && read.length > 0 ? { write, read } : undefined;
};

/** What was stored, or came from another device, as choices: what doesn't fit is left out */
export const asStoreChoices: StoredAs<StoreChoices> = (value) => {
  if (!isObject(value)) return undefined;
  const paths = Object.entries(value).flatMap(([path, of]) => {
    const kept = Object.entries(isObject(of) ? of : {}).flatMap(([data, choice]) => {
      const as = asChoice(choice);
      return as ? [[data, as] as const] : [];
    });
    return kept.length > 0 ? [[path, Object.fromEntries(kept)] as const] : [];
  });
  return Object.fromEntries(paths);
};

// Module state: whose choices count now, and those the storage refused (they hold for this page)
let account: string | undefined;
const unstored = new Map<string, StoreChoices>();
const listeners = new Set<() => void>();
const changed = () => {
  for (const listener of [...listeners]) listener();
};

const store = (key: string, value: string): boolean => {
  try {
    if (!globalThis.localStorage) return false;
    localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
};

/** Whose choices count: who is signed in, else who was last (their sync isn't connected yet) */
export const storeAccount = (): string => {
  if (account !== undefined) return account;
  try {
    return globalThis.localStorage?.getItem(ACCOUNT_KEY) ?? '';
  } catch {
    return '';
  }
};

/** Another account's choices count from now on (sync says who signed in) */
export function setStoreAccount(pubkey: string): void {
  const before = storeAccount();
  account = pubkey;
  store(ACCOUNT_KEY, pubkey);
  // Chosen before anybody signed in: they are the first account's
  if (before === '' && pubkey !== '') {
    const early = readStoreChoices('');
    if (Object.keys(early).length > 0) {
      if (Object.keys(readStoreChoices(pubkey)).length === 0) write(early, pubkey);
      write({}, '');
    }
  }
  if (before !== pubkey) changed();
}

/** The user's choices */
export const readStoreChoices = (of = storeAccount()): StoreChoices =>
  unstored.get(of) ?? readStoredJson(CHOICES_KEY + of, asStoreChoices, {});

function write(choices: StoreChoices, of: string): void {
  if (store(CHOICES_KEY + of, JSON.stringify(choices))) unstored.delete(of);
  else unstored.set(of, choices);
}

/** Replaces the user's choices */
export function saveStoreChoices(choices: StoreChoices): void {
  write(choices, storeAccount());
  changed();
}

/** `choices` with another one for `ref`; undefined: what is above it counts again */
export const withStoreChoice = (
  choices: StoreChoices,
  { path, data }: StoreRef,
  choice: StoreChoice | undefined
): StoreChoices => {
  const { [path]: of = {}, ...others } = choices;
  const { [data]: _, ...rest } = of;
  const next = choice ? { ...rest, [data]: choice } : rest;
  return Object.keys(next).length > 0 ? { ...others, [path]: next } : others;
};

/** The user chose where `ref` is kept; undefined: as the step above it */
export const chooseStore = (ref: StoreRef, choice: StoreChoice | undefined): void =>
  saveStoreChoices(withStoreChoice(readStoreChoices(), ref, choice));

/** Calls `listener` when a choice changed, or another account's count; returns the stop */
export function onStoreChoicesChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
