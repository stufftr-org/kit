/**
 * @stufftr/ui - The user's say over where their values are kept (#713, Q28). The manifest proposes
 * a target, the app may override it, and the user has the final say: the first time a value would
 * be kept outside this device, they are asked (where it goes, who can read it) and may keep it on
 * this device instead. `local` is never asked. Their answers are kept on this device
 * (`stufftr:keep-choices`), listed by `keepChoices` and changed by `setKeepChoice` (the value
 * moves with the choice).
 *
 * The question is asked through the prompt a UI registers (`setKeepPrompt`; `@stufftr/ui/web`'s
 * `<str-keep-prompt>`). Without one, nothing leaves the device: values are kept in `local`.
 * A target nothing keeps in here falls back (`availableKeepTarget`): `space:community` to
 * `space:private` (the user's private space when sync runs), that one and any other to this device
 * (Q30 on #713). The settings all the user's apps share (`Keeper.shared`, evolustr's settings
 * event) are never written with a page's values: only `shareKept`, a component's own button, writes
 * there, and only keys a component registered (`registerSharedSetting`, Q31 on #713).
 * Framework-free; storage is used only where there is one.
 */

import {
  type KeepReach,
  type KeepResult,
  keeperOf,
  LOCAL_KEEPER,
  readKept,
  writeKept,
  writeKeptAll,
} from './keep';
import { type SharedSetting, sharedSettingOf } from './sharedSettings';

/**
 * The targets a manifest may name (`persist`); apps may also name their own registered ones.
 * `nostr` isn't one: the shared settings are for a component's own button (`shareKept`)
 */
export const KEEP_TARGETS = ['local', 'space:private', 'space:community'] as const;

export type KeepTarget = (typeof KEEP_TARGETS)[number];

/**
 * Where a target nothing keeps in here falls back to, tried in turn until one has a keeper; any
 * target not listed falls back to this device (`local`, always kept)
 */
export const KEEP_FALLBACKS: Readonly<Record<string, string>> = {
  'space:community': 'space:private',
};

/**
 * The target a value asked for `target` is kept in here: the target when it has a keeper, else its
 * fallback's (`KEEP_FALLBACKS`), else this device. E.g. `space:community` without a community: the
 * private space while sync runs (`startEvolustrSync` registers it), else this device
 */
export function availableKeepTarget(target: string): string {
  let at = target;
  const seen = new Set<string>();
  while (!keeperOf(at) && !seen.has(at)) {
    seen.add(at);
    at = KEEP_FALLBACKS[at] ?? LOCAL_KEEPER;
  }
  return keeperOf(at) ? at : LOCAL_KEEPER;
}

const REACH: Readonly<Record<string, KeepReach>> = {
  local: 'device',
  'space:private': 'devices',
  'space:community': 'community',
  nostr: 'apps',
};

/** Who can read what `target` keeps: its keeper's `reach`, else by name; an app's own: `app` */
export const keepReach = (target: string): KeepReach =>
  keeperOf(target)?.reach ?? REACH[target] ?? 'app';

/** Asked the first time a value would be kept outside this device */
export interface KeepConsentQuestion {
  kind: 'consent';
  /** What is kept (the key it's kept under) */
  key: string;
  target: string;
  reach: KeepReach;
  /** What it is, for the user (e.g. "Your theme", a page's name) */
  label?: string;
  /** The shared settings it writes and what each holds ("Use for all apps" to `Keeper.shared`) */
  settings?: SharedSetting[];
}

/** Asked when values kept on this device could now move to `target` (sync became active) */
export interface KeepMoveQuestion {
  kind: 'move';
  target: string;
  reach: KeepReach;
  /** How many values would move */
  count: number;
}

export type KeepQuestion = KeepConsentQuestion | KeepMoveQuestion;

/** `target`: keep it there (or move it); `device`: keep it on this device only */
export type KeepAnswer = 'target' | 'device';

/** Asks the user; undefined: no answer (closed), kept on this device and asked again later */
export type KeepPrompt = (question: KeepQuestion) => Promise<KeepAnswer | undefined>;

let prompt: KeepPrompt | undefined;

/** Registers the UI that asks the user; returns the function that takes it out again */
export function setKeepPrompt(next: KeepPrompt): () => void {
  prompt = next;
  return () => {
    if (prompt === next) prompt = undefined;
  };
}

/** Whether a UI to ask the user is registered */
export const hasKeepPrompt = (): boolean => prompt !== undefined;

/** Asks the user through the registered prompt; undefined without one or without an answer */
export async function askKeep(question: KeepQuestion): Promise<KeepAnswer | undefined> {
  if (!prompt) return undefined;
  try {
    return await prompt(question);
  } catch {
    return undefined;
  }
}

/** The user's choice for one kept value */
export interface KeepChoice {
  key: string;
  /** The target they were asked about */
  target: string;
  keep: KeepAnswer;
  label?: string;
  /** When they chose (ms) */
  at: number;
}

/** Where the user's choices are kept on this device (`localStorage`) */
export const KEEP_CHOICES_KEY = 'stufftr:keep-choices';

/** Choices when this device has no storage: for this page only */
let unstored: Record<string, KeepChoice> = {};
/** Questions closed without an answer, this page: kept on this device, asked again next time */
const unanswered = new Set<string>();
const pending = new Map<string, Promise<string>>();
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

function readChoices(): Record<string, KeepChoice> {
  const store = storage();
  if (!store) return unstored;
  try {
    const raw: unknown = JSON.parse(store.getItem(KEEP_CHOICES_KEY) ?? '{}');
    if (typeof raw !== 'object' || raw === null) return {};
    return Object.fromEntries(Object.entries(raw).filter(([, value]) => isChoice(value)));
  } catch {
    return {};
  }
}

function saveChoices(choices: Record<string, KeepChoice>): void {
  const store = storage();
  try {
    if (!store) throw new Error('no storage');
    store.setItem(KEEP_CHOICES_KEY, JSON.stringify(choices));
  } catch {
    unstored = choices;
  }
  for (const listener of listeners) listener();
}

const ok = <T>(data: T): KeepResult<T> => ({ success: true, data });
const failed = (message: string): KeepResult<never> => ({
  success: false,
  error: new Error(message),
});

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
  if (target === LOCAL_KEEPER) return LOCAL_KEEPER;
  const choice = readChoices()[key];
  if (choice?.target === target) return choice.keep === 'device' ? LOCAL_KEEPER : target;
  return unanswered.has(`${target}\n${key}`) ? LOCAL_KEEPER : undefined;
}

/**
 * Where `key`'s value goes when it's kept in `target`: the target once the user agreed, else this
 * device (`local`). Asks the first time (once at a time per key), and remembers the answer
 */
export function keepPlace(
  requested: string,
  key: string,
  options: { label?: string; settings?: SharedSetting[] } = {}
): Promise<string> {
  const target = availableKeepTarget(requested);
  const known = knownKeepPlace(target, key);
  if (known) return Promise.resolve(known);
  const asking = `${target}\n${key}`;
  const waiting = pending.get(asking);
  if (waiting) return waiting;
  const question: KeepConsentQuestion = {
    kind: 'consent',
    key,
    target,
    reach: keepReach(target),
    ...(options.label ? { label: options.label } : {}),
    ...(options.settings?.length ? { settings: options.settings } : {}),
  };
  const asked = askKeep(question)
    .then((answer) => {
      if (!answer) {
        unanswered.add(asking);
        return LOCAL_KEEPER;
      }
      const label = options.label;
      saveChoices({
        ...readChoices(),
        [key]: { key, target, keep: answer, ...(label ? { label } : {}), at: Date.now() },
      });
      return answer === 'device' ? LOCAL_KEEPER : target;
    })
    .finally(() => pending.delete(asking));
  pending.set(asking, asked);
  return asked;
}

/**
 * The value kept for `key` in `target`, where the user keeps it: an explicit target's
 * (`Keeper.explicit`) copy on this device first, then the target; another target first, then this
 * device (what was kept here before they agreed). Reading never asks: nothing leaves the device
 */
export async function readKeptValue(requested: string, key: string): Promise<KeepResult<unknown>> {
  const target = availableKeepTarget(requested);
  const keeper = keeperOf(target);
  const place = knownKeepPlace(target, key);
  if (!keeper || keeper.shared || place === LOCAL_KEEPER) return readKept(LOCAL_KEEPER, key);
  const order = keeper.explicit ? [LOCAL_KEEPER, target] : [target, LOCAL_KEEPER];
  let last: KeepResult<unknown> = ok(undefined);
  for (const from of order) {
    last = await readKept(from, key);
    if (!last.success || last.data !== undefined) return last;
  }
  return last;
}

/**
 * Keeps `value` for `key` where the user agreed (`keepPlace`: asked the first time); resolves to
 * where it went. A target with no keeper here is its fallback (`availableKeepTarget`). An
 * explicit target (`Keeper.explicit`) is written only with `explicit` (the user's own action);
 * otherwise it stays on this device. The settings all the user's apps share (`Keeper.shared`) are
 * never written here, not even with `explicit`: only `shareKept` writes there
 */
export async function writeKeptValue(
  requested: string,
  key: string,
  value: unknown,
  options: { label?: string; explicit?: boolean } = {}
): Promise<KeepResult<string>> {
  const target = availableKeepTarget(requested);
  const keeper = keeperOf(target);
  const automatic = keeper?.explicit === true && options.explicit !== true;
  const local = !keeper || keeper.shared === true || automatic;
  const place = local ? LOCAL_KEEPER : await keepPlace(target, key, options);
  const written = await writeKept(place, key, value);
  return written.success ? ok(place) : written;
}

/**
 * "Use for all apps": the user's action that writes `values` (one write: `writeKeptAll`) to an
 * explicit target such as `nostr`, after they agreed for `key` (asked the first time). Resolves
 * to where it went: `local` when they keep it on this device. In shared settings only keys a
 * component registered (`registerSharedSetting`): any other key fails as a result, before the user
 * is asked and with nothing written; the question lists the registered keys' descriptions
 */
export async function shareKept(
  target: string,
  key: string,
  values: Readonly<Record<string, unknown>>,
  options: { label?: string } = {}
): Promise<KeepResult<string>> {
  const keeper = keeperOf(target);
  if (!keeper) return failed(`Nothing keeps values in "${target}"`);
  const settings: SharedSetting[] = [];
  if (keeper.shared) {
    for (const name of Object.keys(values)) {
      const setting = sharedSettingOf(name);
      if (!setting) {
        return failed(`"${name}" isn't a registered shared setting: not written for all apps`);
      }
      settings.push(setting);
    }
  }
  const place = await keepPlace(target, key, { ...options, settings });
  if (place === LOCAL_KEEPER) return ok(place);
  const written = await writeKeptAll(target, values);
  return written.success ? ok(place) : written;
}

/**
 * Changes where the user keeps `key` (their review of what is kept where): the value moves with
 * the choice, unless the target is explicit (written on their next "Use for all apps")
 */
export async function setKeepChoice(key: string, keep: KeepAnswer): Promise<KeepResult<void>> {
  const choices = readChoices();
  const choice = choices[key];
  if (!choice) return failed(`Nothing is kept for "${key}"`);
  if (choice.keep === keep) return ok(undefined);
  const keeper = keeperOf(choice.target);
  if (keeper && !(keep === 'target' && keeper.explicit)) {
    const [from, to] =
      keep === 'device' ? [choice.target, LOCAL_KEEPER] : [LOCAL_KEEPER, choice.target];
    const value = await readKept(from, key);
    if (!value.success) return value;
    if (value.data !== undefined) {
      const written = await writeKept(to, key, value.data);
      if (!written.success) return written;
    }
  }
  saveChoices({ ...readChoices(), [key]: { ...choice, keep, at: Date.now() } });
  return ok(undefined);
}

/** Forgets every choice and unanswered question (tests; a "reset" in an app's settings) */
export function clearKeepChoices(): void {
  unanswered.clear();
  unstored = {};
  try {
    storage()?.removeItem(KEEP_CHOICES_KEY);
  } catch {
    // storage refused: nothing was kept there
  }
  for (const listener of listeners) listener();
}
