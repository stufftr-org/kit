/**
 * The user's three choices for everything at once (ADR-0033): nothing leaves this device,
 * everything but the texts goes to their own devices, or everything does. What is shared with a
 * group is always a choice of its own: a preset neither starts nor ends it.
 */

import {
  isUnder,
  type StoreChoice,
  type StoreChoices,
  type StoreData,
  storeRoot,
  withPlace,
} from '@stufftr/core/helpers/stores';
import type { RegisteredStores } from './storeRegistry';

export const STORE_PRESETS = ['nothing', 'exceptTexts', 'everything'] as const;
export type StorePresetName = (typeof STORE_PRESETS)[number];

const placeIn = (preset: StorePresetName, data: StoreData): 'device' | 'private' =>
  data.max === 'device' || preset === 'nothing' || (preset === 'exceptTexts' && data.text)
    ? 'device'
    : 'private';

const isShared = ({ write, read }: StoreChoice): boolean =>
  [...write, ...read].some((place) => place === 'community' || place === 'nostr');

/** A shared choice with its own copy where the preset says */
const ownCopy = (choice: StoreChoice, place: 'device' | 'private'): StoreChoice => {
  const as = (places: StoreChoice['write']) =>
    withPlace(withPlace(places, 'device', place === 'device'), 'private', place === 'private');
  return { write: as(choice.write), read: as(choice.read) };
};

/** The choices a preset makes, with what is shared with groups as it was */
export function presetChoices(
  preset: StorePresetName,
  registered: readonly RegisteredStores[],
  before: StoreChoices = {}
): StoreChoices {
  const next: Record<string, Record<string, StoreChoice>> = {};
  const set = (path: string, data: string, choice: StoreChoice) => {
    next[path] = { ...next[path], [data]: choice };
  };
  const all = registered.map(({ stores }) => ({ root: storeRoot(stores.path), ...stores }));
  for (const { root, data } of all) {
    for (const [name, spec] of Object.entries(data)) {
      const place = placeIn(preset, spec);
      if (spec.max !== 'device') set(root, name, { write: [place], read: [place] });
    }
  }
  for (const [path, of] of Object.entries(before)) {
    for (const [name, choice] of Object.entries(of)) {
      const spec = all.find(({ root, data }) => isUnder(path, root) && data[name])?.data[name];
      if (spec && isShared(choice)) set(path, name, ownCopy(choice, placeIn(preset, spec)));
    }
  }
  return next;
}

/** The preset the choices are; undefined: chosen one by one, or not at all */
export const presetOf = (
  choices: StoreChoices,
  registered: readonly RegisteredStores[]
): StorePresetName | undefined =>
  STORE_PRESETS.find((preset) => {
    const wanted = presetChoices(preset, registered, choices);
    const count = (of: StoreChoices) =>
      Object.values(of).reduce((sum, data) => sum + Object.keys(data).length, 0);
    return (
      count(wanted) === count(choices) &&
      Object.entries(wanted).every(([path, of]) =>
        Object.entries(of).every(
          ([data, choice]) => JSON.stringify(choices[path]?.[data]) === JSON.stringify(choice)
        )
      )
    );
  });
