/**
 * @stufftr/plugins/consent - What the user agreed to (#598, ADR-0020)
 *
 * Two kinds of tickbox sit next to Publish:
 *
 * - Actions that sign events of their own (a venue's page): offered at every publish, their
 *   default the manifest's (`input.default`, `required`).
 * - A manifest's settings that send data elsewhere or lower privacy (`ConsentSetting` of the
 *   field plugins: upload servers, search relays, keeping a photo's location). Those that send
 *   data before Publish are also shown at their field, before first use. Until ticked the field
 *   works without them (`withConsent`). For a manifest the app doesn't trust they start unticked,
 *   whatever the manifest says; the app decides which it trusts (`setConsentPolicy`: a community
 *   app may trust its own manifests, a general app trusts none).
 *
 * Choices are remembered on this device per manifest (its address) and the settings it has
 * (`consentScope` includes their hash: changed servers ask again), with the last choice as the
 * next default. Data use of actions (`third-party`, `paid`) is explained once. Kept in
 * `localStorage` (`stufftr:consent`) when there is one; without it nothing is remembered. Event
 * kinds aren't part of consent (`kindPolicy` of `@stufftr/manifest`).
 */

import { isObject } from '@stufftr/core/helpers/json';
import {
  isBoolean,
  isString,
  listOf,
  readStoredJson,
  recordOf,
} from '@stufftr/core/helpers/storedJson';
import { groupFields, isGroupField } from '@stufftr/manifest/groupFields';
import { derivedManifest } from '@stufftr/manifest/loader';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import { getField } from './fields';
import { publishSteps, stepEnabled } from './publish';
import type { ConsentSetting, FieldPlugin, PostField } from './types';

const KEY = 'stufftr:consent';

interface Stored {
  /** By `<scope>\u0000<step id>` */
  choices: Record<string, boolean>;
  /** Action ids whose data use was explained */
  explained: string[];
}

const storage = (): Storage | undefined =>
  typeof localStorage === 'undefined' ? undefined : localStorage;

const asStored = (value: unknown): Stored | undefined =>
  isObject(value)
    ? {
        choices: recordOf(isBoolean)(value.choices) ?? {},
        explained: listOf(isString)(value.explained) ?? [],
      }
    : undefined;

function read(): Stored {
  return readStoredJson(KEY, asStored, { choices: {}, explained: [] });
}

function write(stored: Stored): void {
  try {
    storage()?.setItem(KEY, JSON.stringify(stored));
  } catch {
    // Full or blocked storage: the choice just isn't remembered
  }
}

const choiceKey = (scope: string, stepId: string): string => `${scope}\u0000${stepId}`;

// --- The app's policy ---------------------------------------------------------------------------

/** Which manifests the app trusts: their data settings start as the manifest has them */
export interface ConsentPolicy {
  /** `ref` is the manifest's address when the composer has one, else its id */
  trusts?: (manifest: NostrPostManifest, ref: string) => boolean;
}

// Module state: the app's policy (a general app trusts no manifest)
let policy: ConsentPolicy = {};

/** Sets which manifests the app trusts (e.g. a community app its own); default: none */
export function setConsentPolicy(next: ConsentPolicy): void {
  policy = next;
}

/** Whether the app trusts a manifest (`setConsentPolicy`) */
export const trustsManifest = (manifest: NostrPostManifest, ref?: string): boolean =>
  policy.trusts?.(manifest, ref ?? manifest.id) ?? false;

// --- Data settings -------------------------------------------------------------------------------

/** A field's setting that needs the user's consent */
export interface DataSetting {
  /** `<field id>:<setting id>`; a group's field by its path (`lineup.photo:upload-servers`) */
  id: string;
  field: PostField;
  /** The field's path: its id, in a group after the group's */
  path: string;
  /** The manifest's field it is at: itself, or the group it's in */
  at: string;
  setting: ConsentSetting;
}

/** The manifest's settings that send data elsewhere or lower privacy, in field order */
export function dataSettings(
  manifest: NostrPostManifest,
  pluginOf: (id: string) => FieldPlugin | undefined = getField
): DataSetting[] {
  const settingsIn = (fields: readonly PostField[], group?: string): DataSetting[] =>
    fields.flatMap((field) => {
      const path = group === undefined ? field.id : `${group}.${field.id}`;
      const at = path.split('.')[0] ?? path;
      const own = (pluginOf(field.uiPlugin)?.consent ?? [])
        .filter((setting) => setting.uses(field.input ?? {}))
        .map((setting) => ({ id: `${path}:${setting.id}`, field, path, at, setting }));
      return [...own, ...settingsIn(groupFields(field), path)];
    });
  return settingsIn(manifest.fields);
}

/** A short stable hash (FNV-1a) of a JSON value */
const hashOf = (value: unknown): string => {
  let hash = 0x811c9dc5;
  for (const char of JSON.stringify(value) ?? '') {
    hash ^= char.codePointAt(0) ?? 0;
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(36);
};

/** What the user agrees to in a manifest: its data settings' values and its declared actions */
export const settingsHash = (
  manifest: NostrPostManifest,
  pluginOf?: (id: string) => FieldPlugin | undefined
): string =>
  hashOf([
    dataSettings(manifest, pluginOf).map((d) => [d.id, d.setting.values(d.field.input ?? {})]),
    manifest.actions ?? [],
  ]);

/**
 * Whose choices: a published manifest's address (`30078:<pubkey>:<d-tag>`) when the composer has
 * one, else the manifest's id; with the hash of what the user agrees to, so changed settings ask
 * again
 */
export const consentScope = (manifest: NostrPostManifest, manifestRef?: string): string =>
  `${manifestRef ?? manifest.id}#${settingsHash(manifest)}`;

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

/**
 * The choices for the manifest's data settings: this publish's `picked` ones, else the remembered
 * ones, else ticked only when the app trusts the manifest (an unknown manifest's settings start
 * unticked, whatever it says)
 */
export function settingChoices(
  manifest: NostrPostManifest,
  scope: string,
  picked: Record<string, boolean> = {},
  options: { manifestRef?: string; pluginOf?: (id: string) => FieldPlugin | undefined } = {}
): Record<string, boolean> {
  const trusted = trustsManifest(manifest, options.manifestRef);
  return Object.fromEntries(
    dataSettings(manifest, options.pluginOf).map((d) => [
      d.id,
      picked[d.id] ?? rememberedChoice(scope, d.id) ?? trusted,
    ])
  );
}

/** The manifest as the user agreed to it: fields whose settings aren't ticked, and why */
export interface ConsentedManifest {
  /** Fields with their unticked settings withheld (`ConsentSetting.withheld`) */
  manifest: NostrPostManifest;
  /** Fields that can't work without an unticked setting, with that setting (a group leaves its out) */
  disabled: Record<string, DataSetting>;
}

/** The manifest with the unticked settings withheld (`settingChoices`) */
export function withConsent(
  manifest: NostrPostManifest,
  choices: Record<string, boolean>,
  pluginOf?: (id: string) => FieldPlugin | undefined
): ConsentedManifest {
  const disabled: Record<string, DataSetting> = {};
  const inputs = new Map<string, PostField['input']>();
  for (const d of dataSettings(manifest, pluginOf)) {
    if (choices[d.id] === true || disabled[d.path]) continue;
    const input = d.setting.withheld(inputs.get(d.path) ?? d.field.input ?? {});
    if (input === undefined) disabled[d.path] = d;
    else inputs.set(d.path, input);
  }
  const inGroups = Object.values(disabled).some((d) => d.path !== d.at);
  if (inputs.size === 0 && !inGroups) return { manifest, disabled };
  const agreed = (field: PostField, path: string): PostField => {
    const own = inputs.has(path) ? { ...field, input: inputs.get(path) } : field;
    if (!isGroupField(own)) return own;
    const fields = groupFields(own)
      .filter((sub) => !disabled[`${path}.${sub.id}`])
      .map((sub) => agreed(sub, `${path}.${sub.id}`));
    return { ...own, input: { ...own.input, fields } };
  };
  const fields = manifest.fields.map((f) => agreed(f, f.id));
  return { manifest: derivedManifest(manifest, { ...manifest, fields }), disabled };
}

// --- For composers -----------------------------------------------------------------------------

/** A composer's consent: the manifest's address, if any, and this publish's picks by id */
export interface ConsentState {
  manifestRef?: string;
  picked: Record<string, boolean>;
}

/** Every choice a publish runs with: steps that sign events and data settings, by id */
export function consentChoices(
  manifest: NostrPostManifest,
  formData: Record<string, unknown>,
  state: ConsentState
): Record<string, boolean> {
  const scope = consentScope(manifest, state.manifestRef);
  return {
    ...publishChoices(manifest, formData, scope, state.picked),
    ...settingChoices(manifest, scope, state.picked, { manifestRef: state.manifestRef }),
  };
}

/** The picks with the user's new choice, remembered as the next default */
export function pickConsent(
  manifest: NostrPostManifest,
  state: ConsentState,
  id: string,
  enabled: boolean
): Record<string, boolean> {
  rememberChoice(consentScope(manifest, state.manifestRef), id, enabled);
  return { ...state.picked, [id]: enabled };
}

/** The texts of a setting (`ConsentSetting.messages`); apps translate them by setting id */
export type ConsentMessages = ConsentSetting['messages'];

// Module state: the app's texts by setting id
const messageOverrides = new Map<string, Partial<ConsentMessages>>();

/** Replaces the English texts of settings, by setting id (`upload-servers`) */
export function setConsentMessages(byId: Record<string, Partial<ConsentMessages>>): void {
  for (const [id, messages] of Object.entries(byId)) messageOverrides.set(id, messages);
}

/** A setting's texts, with the app's translations */
export const consentMessages = (setting: ConsentSetting): ConsentMessages => ({
  ...setting.messages,
  ...messageOverrides.get(setting.id),
});

/** A tickbox for a data setting (the shape `<str-tick-list>` takes) */
export interface ConsentTick {
  id: string;
  label: string;
  /** What happens while it's unticked; empty once it's ticked, as it's no longer so */
  description: string;
  checked: boolean;
}

/**
 * The tickboxes for the manifest's data settings: all of them next to Publish, or with `field`
 * the ones at that field that send data before Publish (shown there before first use)
 */
export function consentTicks(
  manifest: NostrPostManifest,
  choices: Record<string, boolean>,
  field?: string
): ConsentTick[] {
  return dataSettings(manifest)
    .filter((d) => field === undefined || (d.at === field && d.setting.beforePublish))
    .map((d) => {
      const messages = consentMessages(d.setting);
      const checked = choices[d.id] === true;
      return {
        id: d.id,
        label: messages.label,
        description: checked ? '' : messages.withheld,
        checked,
      };
    });
}
