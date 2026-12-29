/**
 * @stufftr/local - Where the user keeps the values pages keep (`persist`, a theme): in the one list
 * of choices (`storeChoices`, ADR-0033) under `pages/<page>/<value>`. Beside it this device notes what each
 * value is and where its page asked for it, for the list the user changes it in, and the questions
 * they closed without an answer
 */

import { isObject } from '@stufftr/core/helpers/json';
import { readStoredJson, recordOf } from '@stufftr/core/helpers/storedJson';
import { type StorePlace, type StoreRef, storePath } from '@stufftr/core/helpers/stores';
import { DEVICE_KEEPER, keeperOf, writeStored } from './keep';
import { KEPT_SETTING_PREFIX } from './keepers';
import type { KeepAnswer } from './keepQuestion';
import { availableKeepTarget, keepReach } from './keepTargets';
import {
  onStoreChoicesChange,
  readStoreChoices,
  saveStoreChoices,
  withStoreChoice,
} from './storeChoices';
import { placesOf, type RegisteredStores, registerStores } from './storeRegistry';

/** What a page keeps, by the key it is kept under */
interface KeptNote {
  key: string;
  /** The target its page asked for */
  target: string;
  label?: string;
  /** Whom it shares with, when they were asked: a community's group */
  group?: string;
  /** When it was first kept, or chosen (ms) */
  at: number;
}

/** The user's choice for one kept value */
export interface KeepChoice extends KeptNote {
  keep: KeepAnswer;
}

/** Where this device notes what pages keep (`localStorage`) */
export const KEEP_CHOICES_KEY = 'stufftr:keep-choices';

const PAGES = 'pages';
const PAGE_PATH = 'pages/${page}/${value}';
/** `<page>#<pointer>` under its page; a value of no page (the theme) by its key */
const keptRef = (key: string): StoreRef => {
  const at = key.lastIndexOf('#');
  const path =
    at < 0
      ? storePath('pages/${value}', { value: key })
      : storePath(PAGE_PATH, { page: key.slice(0, at), value: key.slice(at + 1) });
  return { path, data: 'kept' };
};

/** What pages keep, as data the user chooses for */
const PAGE_STORES: RegisteredStores = {
  id: PAGES,
  label: 'Pages',
  stores: {
    path: PAGE_PATH,
    data: {
      kept: {
        label: 'What pages remember (theme, filters)',
        default: 'private',
        max: 'nostr',
        merge: 'newest',
        readers: ['components', 'manifest'],
      },
    },
  },
  // A group is asked about per value, with its name
  sharing: () => false,
  setting: (name) =>
    name.startsWith(KEPT_SETTING_PREFIX)
      ? keptRef(name.slice(KEPT_SETTING_PREFIX.length))
      : undefined,
};
registerStores(PAGE_STORES);

/** All the notes when the storage refused them (none, full): they count for this page */
let unstored: Record<string, KeptNote> | undefined;
/** Questions closed without an answer, this page: kept on this device, asked again next time */
const unanswered = new Set<string>();
const listeners = new Set<() => void>();
const changed = () => {
  for (const listener of [...listeners]) listener();
};

const storage = (): Storage | undefined => {
  try {
    return globalThis.localStorage ?? undefined;
  } catch {
    return undefined;
  }
};

const isNote = (value: unknown): value is KeptNote =>
  isObject(value) && typeof value.key === 'string' && typeof value.target === 'string';

const readNotes = (): Record<string, KeptNote> =>
  unstored ?? readStoredJson(KEEP_CHOICES_KEY, recordOf(isNote), {});

const saveNotes = (notes: Record<string, KeptNote>): void => {
  unstored = writeStored(storage, KEEP_CHOICES_KEY, notes).success ? undefined : notes;
};

/** A target as a place of the list: an app's own storage counts as the farthest */
const placeOf = (target: string): StorePlace => {
  const reach = keepReach(target);
  if (reach === 'device') return 'device';
  if (reach === 'devices') return 'private';
  return reach === 'community' ? 'community' : 'nostr';
};

const keepOf = ({ key, target }: { key: string; target: string }): KeepAnswer =>
  placesOf(keptRef(key)).write.includes(placeOf(target)) ? 'target' : 'device';

/** What pages keep, each with where the user has it now, by key */
export const readChoices = (): Record<string, KeepChoice> =>
  Object.fromEntries(
    Object.entries(readNotes()).map(([key, note]) => [key, { ...note, keep: keepOf(note) }])
  );

/** The user chose: noted, and put in their list */
export function saveChoices(chosen: readonly KeepChoice[]): void {
  const notes = { ...readNotes() };
  let choices = readStoreChoices();
  for (const { keep, ...note } of chosen) {
    notes[note.key] = note;
    const places = [keep === 'device' ? 'device' : placeOf(note.target)] as const;
    choices = withStoreChoice(choices, keptRef(note.key), { write: places, read: places });
  }
  saveNotes(notes);
  saveStoreChoices(choices);
}

/** A value kept without asking (their own devices): noted, so the user can change it */
export function noteKept(key: string, target: string, label?: string): void {
  const notes = readNotes();
  if (notes[key]?.target === target) return;
  saveNotes({ ...notes, [key]: { key, target, ...(label ? { label } : {}), at: Date.now() } });
  changed();
}

/** What pages keep and where, by label (or key) */
export const keepChoices = (): KeepChoice[] =>
  Object.values(readChoices()).sort((a, b) => (a.label ?? a.key).localeCompare(b.label ?? b.key));

/** The user's choice for `key`; undefined before it was kept or asked about */
export const keepChoiceOf = (key: string): KeepChoice | undefined => readChoices()[key];

/** Calls `listener` when a choice changed; returns the function that stops it */
export function onKeepChoicesChange(listener: () => void): () => void {
  listeners.add(listener);
  const stop = onStoreChoicesChange(listener);
  return () => {
    stop();
    listeners.delete(listener);
  };
}

/**
 * Where `key` goes in `target` without asking: undefined while the user hasn't been asked. Their
 * own devices need no question, only a group or another app does. A target with no keeper here is
 * its fallback (`availableKeepTarget`)
 */
export function knownKeepPlace(requested: string, key: string): string | undefined {
  const target = availableKeepTarget(requested);
  // This device's storage, and another place on it (the page's address): nothing to ask
  if (keeperOf(target)?.reach === 'device') return target;
  const isOwn = keepReach(target) === 'devices';
  if (isOwn || readNotes()[key]?.target === target) {
    return keepOf({ key, target }) === 'device' ? DEVICE_KEEPER : target;
  }
  return unanswered.has(`${target}\n${key}`) ? DEVICE_KEEPER : undefined;
}

/** `key`'s question about `target` was closed without an answer */
export const markUnanswered = (target: string, key: string): void => {
  unanswered.add(`${target}\n${key}`);
};

/** `key` may be asked about `target` again */
export const askAgain = (target: string, key: string): void => {
  unanswered.delete(`${target}\n${key}`);
};

/** Forgets what is kept, every choice about it and unanswered question (tests; a "reset") */
export function clearKeepChoices(): void {
  unanswered.clear();
  unstored = undefined;
  let choices = readStoreChoices();
  for (const key of Object.keys(readNotes())) {
    choices = withStoreChoice(choices, keptRef(key), undefined);
  }
  try {
    storage()?.removeItem(KEEP_CHOICES_KEY);
  } catch {
    // storage refused: nothing was kept there
  }
  saveStoreChoices(choices);
}
