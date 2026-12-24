/**
 * @stufftr/plugins/publish - Running the actions of publishing (#598, ADR-0020)
 *
 * Before and after a post is signed, its manifest's declared actions (`create-venue-page`) and
 * the field actions of fields with a value (a picked entity's new page, saving to lists) run one
 * after another. An action publishes through the `publish` it gets, which checks each event
 * against the action's output contract **before** the caller signs it: an event outside it is
 * never signed. Every composer (posts, wiki pages) shares this; each renders the steps' summaries
 * (`publishSummaries`) itself. Framework-free.
 */

import { asError } from '@stufftr/core/helpers/result';
import { isEmptyValue } from '@stufftr/core/helpers/values';
import type { NostrTag } from '@stufftr/core/nostr/event';
import { publicRelayUrls } from '@stufftr/core/nostr/relays';
import { fieldWithRelays, inputWithRelays } from '@stufftr/manifest/fieldRelays';
import { eventFitsAll, outputContracts } from '@stufftr/manifest/manifestActions';
import type { ActionOutput, ManifestAction, NostrPostManifest } from '@stufftr/manifest/types';
import { publishedFormData } from '@stufftr/manifest/visibility';
import {
  type Action,
  fieldActions,
  getAction,
  type PublishEvent,
  type PublishStepAction,
  type PublishStepContext,
} from './actions';
import type { PostField, PublishedEvent } from './types';

type Trigger = PublishStepAction['trigger'];

/** One action to run while publishing: a declaration, or a field action for one field */
export interface PublishStep {
  /** The declaration's `id`, or `<field id>:<action id>` for a field action */
  id: string;
  action: PublishStepAction;
  declared?: ManifestAction;
  field?: PostField;
  /** The field's whole value (a list runs the step per item) */
  value?: unknown;
  input: Record<string, unknown>;
  /** The user can't untick it (`input.required`) */
  required: boolean;
  /** Ticked unless the user unticks it (`input.default`, else yes) */
  defaultOn: boolean;
  /** It signs events of its own: the user chooses at every publish (`needs.consent`) */
  signs: boolean;
  label: string;
}

const isStep = (action: Action | undefined, trigger: Trigger): action is PublishStepAction =>
  action?.trigger === trigger && typeof action.run === 'function';

function step(
  action: PublishStepAction,
  id: string,
  field: PostField | undefined,
  value: unknown,
  declared?: ManifestAction
): PublishStep {
  const input = declared?.input ?? {};
  return {
    id,
    action,
    ...(declared ? { declared } : {}),
    ...(field ? { field, value } : {}),
    input,
    required: input.required === true,
    defaultOn: input.default !== false,
    signs: action.needs?.consent?.includes('sign-events') ?? false,
    label: declared?.metadata?.label ?? action.label ?? action.id,
  };
}

/** The declared actions with this trigger; one naming a `field` runs when it has a value */
function declaredSteps(manifest: NostrPostManifest, formData: Record<string, unknown>, t: Trigger) {
  return (manifest.actions ?? []).flatMap((declared) => {
    const action = getAction(declared.action);
    if (declared.trigger !== t || !isStep(action, t)) return [];
    const fieldId = declared.input?.field;
    if (typeof fieldId !== 'string')
      return [step(action, declared.id, undefined, undefined, declared)];
    const field = manifest.fields.find((f) => f.id === fieldId);
    const value = formData[fieldId];
    return field && !isEmptyValue(value) ? [step(action, declared.id, field, value, declared)] : [];
  });
}

/** The field actions with this trigger, for each field with a value */
function fieldSteps(manifest: NostrPostManifest, formData: Record<string, unknown>, t: Trigger) {
  return manifest.fields.flatMap((field) => {
    const value = formData[field.id];
    if (isEmptyValue(value)) return [];
    return fieldActions<PublishStepAction>(field.uiPlugin, { trigger: t })
      .filter((action) => isStep(action, t))
      .map((action) => step(action, `${field.id}:${action.id}`, field, value));
  });
}

/** The steps of publishing with `trigger`, declared ones first */
export const publishSteps = (
  manifest: NostrPostManifest,
  formData: Record<string, unknown>,
  trigger: Trigger
): PublishStep[] => {
  // A field hidden by its visibility rule has no value: nothing runs for it (#558)
  const published = publishedFormData(manifest, formData);
  return [
    ...declaredSteps(manifest, published, trigger),
    ...fieldSteps(manifest, published, trigger),
  ];
};

/** Whether a step runs its side effects: required, else the user's choice, else its default */
export const stepEnabled = (s: PublishStep, choices: Record<string, boolean> = {}): boolean =>
  s.required || (choices[s.id] ?? s.defaultOn);

/**
 * `publish` behind output contracts: an event outside any of them is refused before it reaches
 * `publish` (and the signer); without a contract nothing may be published. `label` names the
 * action in the error.
 */
export function contractPublish(
  output: ActionOutput | readonly ActionOutput[] | undefined,
  label: string,
  publish: PublishEvent
): PublishEvent {
  return (event, relays) => {
    if (!output) {
      return Promise.reject(new Error(`${label} has no output contract: it may not publish`));
    }
    const fits = eventFitsAll(event, 'events' in output ? [output] : output);
    if (!fits.success) {
      const { kind, missingTags } = fits.error;
      const why = missingTags.length
        ? `without ${missingTags.join(', ')}`
        : 'of a kind it may not make';
      return Promise.reject(new Error(`${label} may not publish this kind ${kind} event (${why})`));
    }
    return publish(event, relays);
  };
}

/**
 * The step's `publish`: each event checked against the action's registered output contract and
 * the declaration's narrowing of it, both (#598), then the caller's
 */
export const checkedPublish = (s: PublishStep, publish: PublishEvent): PublishEvent =>
  contractPublish(outputContracts(s.declared, s.action.output), s.label, publish);

/** What publishing runs the steps with */
export interface RunStepsOptions {
  pubkey: string;
  /** Signs and publishes an event (the caller's signer and relays) */
  publish: PublishEvent;
  /** The user's choices for steps that sign events, by step id (`PublishStep.id`) */
  choices?: Record<string, boolean>;
}

type Tag = NostrTag;

/** The wiki page (`30818:<pubkey>:<d-tag>`) a step linked, from its `a` tag */
const linkedPage = (tags: Tag[]): { pubkey: string; dTag: string } | undefined => {
  const match = tags.find((t) => t[0] === 'a')?.[1]?.match(/^30818:([^:]+):(.+)$/);
  return match ? { pubkey: match[1] as string, dTag: match[2] as string } : undefined;
};

/** The step's field: of the relays its settings name, public ones only (#705), also headless */
const publicField = (field: PostField): PostField =>
  fieldWithRelays(field, (input) => inputWithRelays(input, publicRelayUrls));

const contextOf = (
  s: PublishStep,
  manifest: NostrPostManifest,
  formData: Record<string, unknown>,
  options: RunStepsOptions
): Omit<PublishStepContext, 'value'> => ({
  manifest,
  formData,
  pubkey: options.pubkey,
  input: s.input,
  ...(s.field ? { field: publicField(s.field) } : {}),
  // Required, else the user's choice; undefined when nobody chose (the action's own default)
  enabled: s.required ? true : options.choices?.[s.id],
  publish: checkedPublish(s, options.publish),
});

/**
 * Runs the `beforePublish` steps (e.g. the venue's page) one after another and returns the tags
 * they add to the post, plus the form data with each linked page set on its item (`wikiEntity`),
 * so the post can be built again with the link in its role. A step that fails rejects, so nothing
 * is published.
 */
export async function runBeforePublish(
  manifest: NostrPostManifest,
  formData: Record<string, unknown>,
  options: RunStepsOptions
): Promise<{ tags: Tag[]; formData: Record<string, unknown> }> {
  const tags: Tag[] = [];
  const linked: Record<string, unknown> = { ...formData };
  // The same value in two fields (one venue as "tasted at" and "purchased at") runs once: a
  // second run could try to create the page the first one just published
  const done = new Map<string, { tags?: Tag[]; value?: unknown } | undefined>();
  for (const s of publishSteps(manifest, formData, 'beforePublish')) {
    const context = contextOf(s, manifest, linked, options);
    const runFor = async (value: unknown) => {
      const key = `${s.action.id}\u0000${JSON.stringify(value)}`;
      const result = done.has(key) ? done.get(key) : await s.action.run({ ...context, value });
      done.set(key, result);
      tags.push(...(result?.tags ?? []));
      if (result?.value !== undefined) return result.value;
      const page = linkedPage(result?.tags ?? []);
      return page && value && typeof value === 'object' ? { ...value, wikiEntity: page } : value;
    };
    if (!s.field) {
      await runFor(undefined);
      continue;
    }
    const value = linked[s.field.id];
    // A list (several venues) runs per item, each linked to its own page
    const items: unknown[] = Array.isArray(value) ? value : [value];
    const results: unknown[] = [];
    for (const item of items) results.push(await runFor(item));
    linked[s.field.id] = Array.isArray(value) ? results : results[0];
  }
  return { tags, formData: linked };
}

/**
 * Runs the `afterPublish` steps once the post is out (`events`; none for a format without kinds),
 * with the form data `runBeforePublish` returned. Every step runs; the errors of those that failed
 * are returned (the post is out either way).
 */
export async function runAfterPublish(
  manifest: NostrPostManifest,
  formData: Record<string, unknown>,
  options: RunStepsOptions & { events: PublishedEvent[] }
): Promise<Error[]> {
  const errors: Error[] = [];
  for (const s of publishSteps(manifest, formData, 'afterPublish')) {
    try {
      const value = s.field ? formData[s.field.id] : undefined;
      await s.action.run({
        ...contextOf(s, manifest, formData, options),
        value,
        events: options.events,
      });
    } catch (error) {
      errors.push(asError(error));
    }
  }
  return errors;
}

/** A step with a summary next to the publish button (its action's `tagName`) */
export interface PublishSummary extends PublishStep {
  tagName: string;
}

/** The summaries to show for the current form data, before and after publishing */
export const publishSummaries = (
  manifest: NostrPostManifest,
  formData: Record<string, unknown>
): PublishSummary[] =>
  (['beforePublish', 'afterPublish'] as const).flatMap((trigger) =>
    publishSteps(manifest, formData, trigger).flatMap((s) =>
      s.action.tagName ? [{ ...s, tagName: s.action.tagName }] : []
    )
  );
