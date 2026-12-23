/**
 * @stufftr/local - The user's say over where their values are kept (#713, Q28). The manifest proposes
 * a target, the app may override it, and the user has the final say: the first time a value would
 * be kept outside this device, they are asked (where it goes, who can read it) and may keep it on
 * this device instead. `device` is never asked. Their answers are kept on this device
 * (`stufftr:keep-choices`), listed by `keepChoices` and changed by `setKeepChoice` (the value
 * moves with the choice).
 *
 * The question is asked through the prompt a UI registers (`setKeepPrompt`; `/web/keep`'s
 * `ensureKeepPrompt`, a `<str-keep-prompt>`). Without one, nothing leaves the device: values are kept in `device`.
 * A target nothing keeps in here falls back (`availableKeepTarget`): `community` (or the
 * group space the page runs in, `community:<id>`, when it isn't open here) to `private`
 * (the user's private space when sync runs), that one and any other to this device (Q30 on #713).
 * A community's question names its group ("members of <group> will see this"). The settings all the user's apps share (`Keeper.shared`, evolustr's settings
 * event) are never written with a page's values: only `shareKept`, a component's own button, writes
 * there, and only keys a component registered (`registerSharedSetting`, Q31 on #713).
 * Framework-free; storage is used only where there is one.
 */

import {
  DEVICE_KEEPER,
  failed,
  type KeepReach,
  type KeepResult,
  keeperOf,
  kept as ok,
  readKept,
  readStored,
  writeKept,
  writeKeptAll,
  writeStored,
} from './keep';
import { type SharedSetting, sharedSettingOf } from './sharedSettings';

/**
 * A community's values: kept in the group space the page runs in (`communityTarget`), else they
 * fall back (`KEEP_FALLBACKS`)
 */
export const COMMUNITY_KEEPER = 'community';

/**
 * The target of one group space, by its id: `community:<id>` (`@stufftr/local/browser`
 * registers one for each space the page opens with its keys)
 */
export const communityTarget = (spaceId: string): string => `${COMMUNITY_KEEPER}:${spaceId}`;

/** `community` for any community's target (`community:<id>`), else the target */
const familyOf = (target: string): string =>
  target.startsWith(`${COMMUNITY_KEEPER}:`) ? COMMUNITY_KEEPER : target;

/**
 * Where a target nothing keeps in here falls back to, tried in turn until one has a keeper; any
 * target not listed falls back to this device (`device`, always kept). A community's target
 * (`community:<id>`) falls back as `community`
 */
export const KEEP_FALLBACKS: Readonly<Record<string, string>> = {
  [COMMUNITY_KEEPER]: 'private',
};

/**
 * The target a value asked for `target` is kept in here: the target when it has a keeper, else its
 * fallback's (`KEEP_FALLBACKS`), else this device. E.g. `community` without a community
 * (no `community:<id>` the page runs in, or its space isn't open here): the private space
 * while sync runs (`startEvolustrSync` registers it), else this device
 */
export function availableKeepTarget(target: string): string {
  let at = target;
  const seen = new Set<string>();
  while (!keeperOf(at) && !seen.has(at)) {
    seen.add(at);
    at = KEEP_FALLBACKS[familyOf(at)] ?? DEVICE_KEEPER;
  }
  return keeperOf(at) ? at : DEVICE_KEEPER;
}

const REACH: Readonly<Record<string, KeepReach>> = {
  device: 'device',
  private: 'devices',
  community: 'community',
  nostr: 'apps',
};

/** Who can read what `target` keeps: its keeper's `reach`, else by name; an app's own: `app` */
export const keepReach = (target: string): KeepReach =>
  keeperOf(target)?.reach ?? REACH[familyOf(target)] ?? 'app';

/** One value the user is asked about: where it would go and who can read it there */
export interface KeepValueQuestion {
  /** What is kept (the key it's kept under) */
  key: string;
  target: string;
  reach: KeepReach;
  /** Whom it shares with: a community's group (its keeper's `group`) */
  group?: string;
  /** What it is, for the user (e.g. "Your theme", "Genre") */
  label?: string;
  /** The shared settings it writes and what each holds ("Use for all apps" to `Keeper.shared`) */
  settings?: SharedSetting[];
}

/**
 * Asked once per page, at the first change that would leave this device (#713, 2026-12-22): every
 * value the page keeps outside it that the user wasn't asked about yet, each answered on its own
 */
export interface KeepConsentQuestion {
  kind: 'consent';
  /** Whose values: the page's name */
  label?: string;
  values: KeepValueQuestion[];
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

/** An answer for every value asked (by key), or one for all; a value left out: this device */
export type KeepReply = KeepAnswer | Readonly<Record<string, KeepAnswer>>;

/** The answer for `key` in `reply` */
export const answerFor = (reply: KeepReply, key: string): KeepAnswer =>
  typeof reply === 'string' ? reply : (reply[key] ?? 'device');

/** Asks the user; undefined: no answer (closed), kept on this device and asked again later */
export type KeepPrompt = (question: KeepQuestion) => Promise<KeepReply | undefined>;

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
export async function askKeep(question: KeepQuestion): Promise<KeepReply | undefined> {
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
/** Questions asked now, by `<target>\n<key>`: where each value goes once answered */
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

/**
 * A place by its name before 2026-12-22 (`local`, `space:private`, `space:community[:<id>]`, #713):
 * choices made then are read under the new names (and saved so once); manifests have no aliases
 */
const renamedPlace = (target: string): string => {
  if (target === 'local') return DEVICE_KEEPER;
  if (target === 'space:private') return 'private';
  return target.startsWith('space:community') ? target.slice('space:'.length) : target;
};

function readChoices(): Record<string, KeepChoice> {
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

function saveChoices(choices: Record<string, KeepChoice>): void {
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
  if (target === DEVICE_KEEPER) return DEVICE_KEEPER;
  const choice = readChoices()[key];
  if (choice?.target === target) return choice.keep === 'device' ? DEVICE_KEEPER : target;
  return unanswered.has(`${target}\n${key}`) ? DEVICE_KEEPER : undefined;
}

/** A value to keep: in `target` (as requested; it may fall back), under `key` */
export interface KeepRequest {
  target: string;
  key: string;
  /** What it is, for the user */
  label?: string;
  /** The shared settings it writes ("Use for all apps") */
  settings?: SharedSetting[];
}

/**
 * Whether the user is asked before keeping in `target`: not for this device, nor for a target
 * written only on their own action (`Keeper.explicit`: asked then, `ask`) or holding the shared
 * settings, which a page's values never reach
 */
const asksFor = (target: string, ask: boolean): boolean => {
  const keeper = keeperOf(target);
  if (target === DEVICE_KEEPER || !keeper) return false;
  return ask || !(keeper.explicit || keeper.shared);
};

/**
 * Where each value goes (by key): its target once the user agreed, else this device (`device`).
 * The first time, asks once for all of them that need it (`KeepConsentQuestion`), together with
 * `alongside`'s (the page's other values) not asked yet, so a page asks one question; a value or
 * place added later asks only about that one. A question closed without an answer isn't asked again
 * in this page session for automatic writes; `ask` (a press of the user's own, like "Use for all
 * apps") asks again
 */
export async function keepPlaces(
  values: readonly KeepRequest[],
  options: { label?: string; ask?: boolean; alongside?: readonly KeepRequest[] } = {}
): Promise<Record<string, string>> {
  const ask = options.ask === true;
  const places: Record<string, string> = {};
  const waits: Promise<unknown>[] = [];
  const toAsk: KeepRequest[] = [];
  for (const value of values) {
    const target = availableKeepTarget(value.target);
    const asking = `${target}\n${value.key}`;
    if (ask) unanswered.delete(asking);
    const known = knownKeepPlace(target, value.key);
    const waiting = pending.get(asking);
    if (!asksFor(target, ask) || known) places[value.key] = known ?? DEVICE_KEEPER;
    else if (waiting) waits.push(waiting.then((place) => (places[value.key] = place)));
    else toAsk.push({ ...value, target });
  }
  if (toAsk.length > 0) {
    const keys = new Set(values.map((value) => value.key));
    for (const other of options.alongside ?? []) {
      const target = availableKeepTarget(other.target);
      const fresh = !knownKeepPlace(target, other.key) && !pending.has(`${target}\n${other.key}`);
      if (!keys.has(other.key) && asksFor(target, false) && fresh) toAsk.push({ ...other, target });
    }
    const answered = askAbout(toAsk, options.label);
    for (const value of toAsk) {
      const asking = `${value.target}\n${value.key}`;
      const place = answered.then((answers) => answers[value.key] ?? DEVICE_KEEPER);
      pending.set(asking, place);
      void place.finally(() => pending.delete(asking));
      if (keys.has(value.key)) waits.push(place.then((at) => (places[value.key] = at)));
    }
  }
  await Promise.all(waits);
  return places;
}

/** Asks one question about `values` (targets resolved), saves the answers; where each goes */
async function askAbout(
  values: readonly KeepRequest[],
  label: string | undefined
): Promise<Record<string, string>> {
  const groups = new Map(values.map((v) => [v.key, keeperOf(v.target)?.group]));
  const question: KeepConsentQuestion = {
    kind: 'consent',
    ...(label ? { label } : {}),
    values: values.map((value) => {
      const group = groups.get(value.key);
      return {
        key: value.key,
        target: value.target,
        reach: keepReach(value.target),
        ...(group ? { group } : {}),
        ...(value.label ? { label: value.label } : {}),
        ...(value.settings?.length ? { settings: value.settings } : {}),
      };
    }),
  };
  const reply = await askKeep(question);
  if (!reply) {
    for (const value of values) unanswered.add(`${value.target}\n${value.key}`);
    return Object.fromEntries(values.map((value) => [value.key, DEVICE_KEEPER]));
  }
  const at = Date.now();
  const choices = { ...readChoices() };
  const places: Record<string, string> = {};
  for (const value of values) {
    const keep = answerFor(reply, value.key);
    const group = groups.get(value.key);
    choices[value.key] = {
      key: value.key,
      target: value.target,
      keep,
      ...(value.label ? { label: value.label } : {}),
      ...(group ? { group } : {}),
      at,
    };
    places[value.key] = keep === 'device' ? DEVICE_KEEPER : value.target;
  }
  saveChoices(choices);
  return places;
}

/** Where `key`'s value goes when it's kept in `target` (`keepPlaces` for one value) */
export async function keepPlace(
  requested: string,
  key: string,
  options: { label?: string; settings?: SharedSetting[]; ask?: boolean } = {}
): Promise<string> {
  const { ask, ...value } = options;
  const places = await keepPlaces([{ target: requested, key, ...value }], {
    ...(ask ? { ask } : {}),
  });
  return places[key] ?? DEVICE_KEEPER;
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
  if (!keeper || keeper.shared || place === DEVICE_KEEPER) return readKept(DEVICE_KEEPER, key);
  const order = keeper.explicit ? [DEVICE_KEEPER, target] : [target, DEVICE_KEEPER];
  let last: KeepResult<unknown> = ok(undefined);
  for (const from of order) {
    last = await readKept(from, key);
    if (!last.success || last.data !== undefined) return last;
  }
  return last;
}

/**
 * Calls `onChange` when the value `readKeptValue` reads for `key` changes in its place, also by
 * someone else (a group's member; `Keeper.watch`); returns the stop. A place that can't tell is
 * never called, nor is a value while the user keeps it only on this device (followed as they
 * change that)
 */
export function watchKeptValue(requested: string, key: string, onChange: () => void): () => void {
  const target = availableKeepTarget(requested);
  const keeper = keeperOf(target);
  if (!keeper?.watch || keeper.shared) return () => undefined;
  const watch = keeper.watch.bind(keeper);
  let unwatch: (() => void) | undefined;
  // Follows the user's choice: watched while kept there, not while only on this device
  // (review 6471440531)
  const follow = (): void => {
    const there = knownKeepPlace(target, key) !== DEVICE_KEEPER;
    if (there && !unwatch) unwatch = watch(key, onChange);
    if (!there && unwatch) {
      unwatch();
      unwatch = undefined;
    }
  };
  follow();
  const unfollow = onKeepChoicesChange(follow);
  return () => {
    unfollow();
    unwatch?.();
  };
}

/**
 * Keeps `value` for `key` where the user agreed (`keepPlace`: asked the first time); resolves to
 * where it went. A target with no keeper here is its fallback (`availableKeepTarget`). An
 * explicit target (`Keeper.explicit`) is written only with `explicit` (the user's own action);
 * otherwise it stays on this device. The settings all the user's apps share (`Keeper.shared`) are
 * never written here, not even with `explicit`: only `shareKept` writes there. `quiet` (a page
 * going away) asks nothing: a value the user hasn't placed yet stays on this device
 */
export async function writeKeptValue(
  requested: string,
  key: string,
  value: unknown,
  options: { label?: string; explicit?: boolean; quiet?: boolean } = {}
): Promise<KeepResult<string>> {
  const target = availableKeepTarget(requested);
  const keeper = keeperOf(target);
  const automatic = keeper?.explicit === true && options.explicit !== true;
  const local = !keeper || keeper.shared === true || automatic;
  // `quiet` asks nothing: a value the user hasn't placed yet stays on this device
  const quietly = () => knownKeepPlace(target, key) ?? DEVICE_KEEPER;
  const place = local
    ? DEVICE_KEEPER
    : options.quiet
      ? quietly()
      : await keepPlace(target, key, options);
  const written = await writeKept(place, key, value);
  return written.success ? ok(place) : written;
}

/**
 * "Use for all apps": the user's action that writes `values` (one write: `writeKeptAll`) to an
 * explicit target such as `nostr`, after they agreed for `key` (asked the first time). Resolves
 * to where it went: `device` when they keep it on this device. In shared settings only keys a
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
  const place = await keepPlace(target, key, { ...options, settings, ask: true });
  if (place === DEVICE_KEEPER) return ok(place);
  const written = await writeKeptAll(target, values);
  return written.success ? ok(place) : written;
}

/**
 * Changes where the user keeps `key` (their review of what is kept where): the value moves with
 * the choice, unless the target is explicit (written on their next "Use for all apps") or holds
 * the shared settings (its keys are the settings', not `key`: nothing to move)
 */
export async function setKeepChoice(key: string, keep: KeepAnswer): Promise<KeepResult<void>> {
  const choices = readChoices();
  const choice = choices[key];
  if (!choice) return failed(`Nothing is kept for "${key}"`);
  if (choice.keep === keep) return ok(undefined);
  const keeper = keeperOf(choice.target);
  if (keeper && !keeper.shared && !(keep === 'target' && keeper.explicit)) {
    const [from, to] =
      keep === 'device' ? [choice.target, DEVICE_KEEPER] : [DEVICE_KEEPER, choice.target];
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
  unstored = undefined;
  try {
    storage()?.removeItem(KEEP_CHOICES_KEY);
  } catch {
    // storage refused: nothing was kept there
  }
  for (const listener of listeners) listener();
}
