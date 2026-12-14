/**
 * @stufftr/plugins/consent - What the user agreed to for actions (#598, ADR-0020)
 *
 * Actions that sign events of their own (a venue's page) are offered at every publish; the last
 * choice is remembered per manifest and step, on this device, as the next default. Actions that
 * send data to a third party or cost money are explained once, the first time. Kept in
 * `localStorage` (`stufftr:consent`) when there is one; without it nothing is remembered.
 */

import type { NostrPostManifest } from '@stufftr/manifest/types';
import { publishSteps, stepEnabled } from './publish';

const KEY = 'stufftr:consent';

interface Stored {
  /** By `<scope>\u0000<step id>` */
  choices: Record<string, boolean>;
  /** Action ids whose data use was explained */
  explained: string[];
}

const storage = (): Storage | undefined =>
  typeof localStorage === 'undefined' ? undefined : localStorage;

function read(): Stored {
  try {
    const parsed = JSON.parse(storage()?.getItem(KEY) ?? '{}') as Partial<Stored>;
    return { choices: parsed.choices ?? {}, explained: parsed.explained ?? [] };
  } catch {
    return { choices: {}, explained: [] };
  }
}

function write(stored: Stored): void {
  try {
    storage()?.setItem(KEY, JSON.stringify(stored));
  } catch {
    // Full or blocked storage: the choice just isn't remembered
  }
}

const choiceKey = (scope: string, stepId: string): string => `${scope}\u0000${stepId}`;

/**
 * Whose choices: a published manifest's address (`30078:<pubkey>:<d-tag>`) when the composer has
 * one, else the manifest's id
 */
export const consentScope = (manifest: NostrPostManifest, manifestRef?: string): string =>
  manifestRef ?? manifest.id;

/** The last choice for a step, undefined when there is none */
export const rememberedChoice = (scope: string, stepId: string): boolean | undefined =>
  read().choices[choiceKey(scope, stepId)];

/** Remembers a choice as the next default */
export function rememberChoice(scope: string, stepId: string, enabled: boolean): void {
  const stored = read();
  write({ ...stored, choices: { ...stored.choices, [choiceKey(scope, stepId)]: enabled } });
}

/** Whether an action's data use (`third-party`, `paid`) was explained already */
export const wasExplained = (actionId: string): boolean => read().explained.includes(actionId);

/** Marks an action's data use as explained */
export function markExplained(actionId: string): void {
  const stored = read();
  if (!stored.explained.includes(actionId)) {
    write({ ...stored, explained: [...stored.explained, actionId] });
  }
}

/**
 * The choices for the steps that sign events, for the current form: this publish's `picked`
 * ones, else the remembered ones, else each step's default; required steps always on
 */
export function publishChoices(
  manifest: NostrPostManifest,
  formData: Record<string, unknown>,
  scope: string,
  picked: Record<string, boolean> = {}
): Record<string, boolean> {
  const choices: Record<string, boolean> = {};
  const steps = [
    ...publishSteps(manifest, formData, 'beforePublish'),
    ...publishSteps(manifest, formData, 'afterPublish'),
  ];
  for (const s of steps.filter((step) => step.signs)) {
    const choice = picked[s.id] ?? rememberedChoice(scope, s.id) ?? s.defaultOn;
    choices[s.id] = stepEnabled(s, { [s.id]: choice });
  }
  return choices;
}
