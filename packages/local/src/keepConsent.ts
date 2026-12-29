/**
 * @stufftr/local - The user's say over where their values are kept (#713, Q28). The manifest proposes
 * a target, the app may override it, and the user has the final say: the first time a value would
 * be shared with a group or another app, they are asked (where it goes, who can read it) and may
 * keep it on this device instead. This device and their own devices are never asked about. Their
 * answers are in the one list of choices (`storeChoices`), listed by `keepChoices` and changed by
 * `setKeepChoice` (the value moves with the choice).
 *
 * The question is asked through the prompt a UI registers (`setKeepPrompt`; `/web/keep`'s
 * `ensureKeepPrompt`, a `<str-keep-prompt>`). Without one, nothing is shared: such values are kept in `device`.
 * A target nothing keeps in here falls back (`availableKeepTarget`): `community` (or the
 * group space the page runs in, `community:<id>`, when it isn't open here) to `private`
 * (the user's private space when sync runs), that one and any other to this device (Q30 on #713).
 * A community's question names its group ("members of <group> will see this"). The settings all the user's apps share (`Keeper.shared`, evolustr's settings
 * event) are never written with a page's values: only `shareKept`, a component's own button, writes
 * there, and only keys a component registered (`registerSharedSetting`, Q31 on #713).
 * Framework-free; storage is used only where there is one.
 */

import { DEVICE_KEEPER, keeperOf } from './keep';
import {
  askAgain,
  type KeepChoice,
  knownKeepPlace,
  markUnanswered,
  saveChoices,
} from './keepChoices';
import { answerFor, askKeep, type KeepQuestion } from './keepQuestion';
import { availableKeepTarget, keepReach } from './keepTargets';
import type { SharedSetting } from './sharedSettings';

/** Questions asked now, by `<target>\n<key>`: where each value goes once answered */
const pending = new Map<string, Promise<string>>();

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
  if (!keeper || keeper.reach === 'device') return false;
  return ask || !(keeper.explicit || keeper.shared);
};

/** Where `key` goes when nobody needs to be asked (or already is); undefined: ask */
const placeWithoutAsking = (
  target: string,
  key: string,
  ask: boolean
): string | Promise<string> | undefined => {
  if (ask) askAgain(target, key);
  const known = knownKeepPlace(target, key);
  if (known) return known;
  return asksFor(target, ask) ? pending.get(`${target}\n${key}`) : DEVICE_KEEPER;
};

/** Those of `values` the user would be asked about and wasn't yet, with their target here */
const notAskedYet = (values: readonly KeepRequest[]): KeepRequest[] =>
  values
    .map((value) => ({ ...value, target: availableKeepTarget(value.target) }))
    .filter(
      ({ target, key }) =>
        asksFor(target, false) && !knownKeepPlace(target, key) && !pending.has(`${target}\n${key}`)
    );

/**
 * Where each value goes (by key): its target once the user agreed, else this device (`device`).
 * The first time, asks once for all of them that need it (`KeepQuestion`), together with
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
    const place = placeWithoutAsking(target, value.key, ask);
    if (place === undefined) toAsk.push({ ...value, target });
    else waits.push(Promise.resolve(place).then((at) => (places[value.key] = at)));
  }
  if (toAsk.length > 0) {
    const keys = new Set(values.map((value) => value.key));
    toAsk.push(...notAskedYet(options.alongside ?? []).filter((other) => !keys.has(other.key)));
    for (const [key, place] of askNow(toAsk, options.label)) {
      if (keys.has(key)) waits.push(place.then((at) => (places[key] = at)));
    }
  }
  await Promise.all(waits);
  return places;
}

/** Asks about `values`; where each goes (by key), `pending` until the user answered */
const askNow = (
  values: readonly KeepRequest[],
  label: string | undefined
): Map<string, Promise<string>> => {
  const answered = askAbout(values, label);
  return new Map(
    values.map(({ target, key }) => {
      const place = answered.then((answers) => answers[key] ?? DEVICE_KEEPER);
      pending.set(`${target}\n${key}`, place);
      void place.finally(() => pending.delete(`${target}\n${key}`));
      return [key, place];
    })
  );
};

/** Asks one question about `values` (targets resolved), saves the answers; where each goes */
async function askAbout(
  values: readonly KeepRequest[],
  label: string | undefined
): Promise<Record<string, string>> {
  const groups = new Map(values.map((v) => [v.key, keeperOf(v.target)?.group]));
  const question: KeepQuestion = {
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
    for (const value of values) markUnanswered(value.target, value.key);
    return Object.fromEntries(values.map((value) => [value.key, DEVICE_KEEPER]));
  }
  const at = Date.now();
  const chosen: KeepChoice[] = [];
  const places: Record<string, string> = {};
  for (const value of values) {
    const keep = answerFor(reply, value.key);
    const group = groups.get(value.key);
    chosen.push({
      key: value.key,
      target: value.target,
      keep,
      ...(value.label ? { label: value.label } : {}),
      ...(group ? { group } : {}),
      at,
    });
    places[value.key] = keep === 'device' ? DEVICE_KEEPER : value.target;
  }
  saveChoices(chosen);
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
