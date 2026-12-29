/**
 * @stufftr/local - Reading, following and writing kept values where the user agreed they go
 * (`keepConsent`), and moving one when they change their mind
 */

import {
  DEVICE_KEEPER,
  failed,
  type KeepResult,
  keeperOf,
  kept as ok,
  readKept,
  writeKept,
  writeKeptAll,
} from './keep';
import {
  knownKeepPlace,
  noteKept,
  onKeepChoicesChange,
  readChoices,
  saveChoices,
} from './keepChoices';
import { keepPlace } from './keepConsent';
import type { KeepAnswer } from './keepQuestion';
import { availableKeepTarget, keepReach } from './keepTargets';
import { type SharedSetting, sharedSettingOf } from './sharedSettings';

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
  if (written.success && place === target && keepReach(target) === 'devices') {
    noteKept(key, target, options.label);
  }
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
  saveChoices([{ ...choice, keep, at: Date.now() }]);
  return ok(undefined);
}
