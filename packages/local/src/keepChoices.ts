/**
 * @stufftr/local - The user's answers to where their values are kept (`keepConsent`), kept on this
 * device, and the questions they closed without one
 */

import { DEVICE_KEEPER, keeperOf, readStored, writeStored } from './keep';
import type { KeepAnswer } from './keepQuestion';
import { availableKeepTarget } from './keepTargets';

/** The user's choice for one kept value */
export interface KeepChoice {
  key: string;
  /** The target they were asked about */
  target: string;
  keep: KeepAnswer;
  label?: string;
  /** Whom it shares with, when they were asked: a community's group */
  group?: string;
  /** When they chose (ms) */
  at: number;
}

/** Where the user's choices are kept on this device (`localStorage`) */
export const KEEP_CHOICES_KEY = 'stufftr:keep-choices';

/** All the choices when the storage refused them (none, full): they count for this page */
let unstored: Record<string, KeepChoice> | undefined;
/** Questions closed without an answer, this page: kept on this device, asked again next time */
const unanswered = new Set<string>();
const listeners = new Set<() => void>();

const storage = (): Storage | undefined => {
  try {
    return globalThis.localStorage ?? undefined;
  } catch {
    return undefined;
  }
};

const isChoice = (value: unknown): value is KeepChoice => {
  const choice = value as Partial<KeepChoice> | null;
  return (
    typeof choice?.key === 'string' &&
    typeof choice.target === 'string' &&
    (choice.keep === 'target' || choice.keep === 'device')
  );
};

/**
 * A place by its name before 2026-12-22 (`local`, `space:private`, `space:community[:<id>]`, #713):
 * choices made then are read under the new names (and saved so once); manifests have no aliases
 */
const renamedPlace = (target: string): string => {
  if (target === 'local') return DEVICE_KEEPER;
  if (target === 'space:private') return 'private';
  return target.startsWith('space:community') ? target.slice('space:'.length) : target;
};

/** The choices kept on this device, by key */
export function readChoices(): Record<string, KeepChoice> {
  if (unstored) return unstored;
  const read = readStored(storage, KEEP_CHOICES_KEY);
  const raw = read.success ? read.data : undefined;
  if (typeof raw !== 'object' || raw === null) return {};
  const choices = Object.values(raw).filter(isChoice);
  const renamed = choices.some((choice) => renamedPlace(choice.target) !== choice.target);
  const current = Object.fromEntries(
    choices.map((choice) => [choice.key, { ...choice, target: renamedPlace(choice.target) }])
  );
  if (renamed) writeStored(storage, KEEP_CHOICES_KEY, current);
  return current;
}

/** Keeps the choices, and tells the listeners */
export function saveChoices(choices: Record<string, KeepChoice>): void {
  unstored = writeStored(storage, KEEP_CHOICES_KEY, choices).success ? undefined : choices;
  for (const listener of listeners) listener();
}

/** The user's choices, by label (or key) */
export const keepChoices = (): KeepChoice[] =>
  Object.values(readChoices()).sort((a, b) => (a.label ?? a.key).localeCompare(b.label ?? b.key));

/** The user's choice for `key`; undefined before they were asked */
export const keepChoiceOf = (key: string): KeepChoice | undefined => readChoices()[key];

/** Calls `listener` when a choice changed; returns the function that stops it */
export function onKeepChoicesChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Where `key` goes in `target` without asking: undefined while the user hasn't been asked. A
 * target with no keeper here is its fallback (`availableKeepTarget`)
 */
export function knownKeepPlace(requested: string, key: string): string | undefined {
  const target = availableKeepTarget(requested);
  // This device's storage, and another place on it (the page's address): nothing to ask
  if (keeperOf(target)?.reach === 'device') return target;
  const choice = readChoices()[key];
  if (choice?.target === target) return choice.keep === 'device' ? DEVICE_KEEPER : target;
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

/** Forgets every choice and unanswered question (tests; a "reset" in an app's settings) */
export function clearKeepChoices(): void {
  unanswered.clear();
  unstored = undefined;
  try {
    storage()?.removeItem(KEEP_CHOICES_KEY);
  } catch {
    // storage refused: nothing was kept there
  }
  for (const listener of listeners) listener();
}
