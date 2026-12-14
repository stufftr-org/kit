/**
 * @stufftr/manifest/manifestActions - A manifest's declared actions (#598, ADR-0020)
 *
 * `attachTo` on a field is the short form of an `extract` action; `manifestActions` gives the
 * declared actions with the short forms expanded (also for a manifest written in code, which the
 * loader never saw). `actionIssues` checks declarations against the actions registered in the
 * app; `eventFits` checks an event against an output contract before it is signed.
 */

import type { JsonSchema } from '@stufftr/core/helpers/jsonSchema';
import type { Result } from '@stufftr/core/helpers/result';
import type { UnsignedNostrEvent } from '@stufftr/core/nostr/event';
import type { ActionOutput, ActionPlace, ActionTrigger, ManifestAction } from './actionTypes';
import type { ManifestIssue } from './loader';
import { validateValue } from './schemaValidation';
import type { NostrPostManifest, PostField } from './types';

/** The registered action `attachTo` stands for */
export const EXTRACT_ACTION = 'extract';

/** What `actionIssues` needs to know of a registered action (an `Action` has it) */
export interface ActionContract {
  trigger?: ActionTrigger;
  place?: ActionPlace;
  input?: JsonSchema;
  output?: ActionOutput;
}

/** The `extract` action a field's `attachTo` stands for */
export const attachAction = (field: PostField): ManifestAction | undefined =>
  field.attachTo
    ? {
        id: `${field.id}-extract`,
        action: EXTRACT_ACTION,
        trigger: 'input',
        input: { from: field.attachTo, to: field.id },
        field: field.id,
      }
    : undefined;

/** The declared actions, with the fields' `attachTo` expanded (a declared id wins) */
export function manifestActions(manifest: NostrPostManifest): ManifestAction[] {
  const declared = manifest.actions ?? [];
  const ids = new Set(declared.map((a) => a.id));
  const expanded = manifest.fields.flatMap((field) => {
    const action = attachAction(field);
    return action && !ids.has(action.id) ? [action] : [];
  });
  return [...declared, ...expanded];
}

/** The declared uses of a registered action, e.g. every `create-venue-page` */
export const declaredUses = (manifest: NostrPostManifest, action: string): ManifestAction[] =>
  manifestActions(manifest).filter((a) => a.action === action);

const extractInput = (action: ManifestAction): { from?: unknown; to?: unknown } =>
  action.action === EXTRACT_ACTION ? (action.input ?? {}) : {};

/** The text field a field is attached to (its `extract` action's `from`) */
export const attachedTo = (manifest: NostrPostManifest, fieldId: string): string | undefined => {
  const found = manifestActions(manifest).find((a) => extractInput(a).to === fieldId);
  const from = found ? extractInput(found).from : undefined;
  return typeof from === 'string' ? from : undefined;
};

/** The fields attached to a text field, in manifest order */
export const fieldsAttachedTo = (manifest: NostrPostManifest, fromId: string): PostField[] => {
  const ids = new Set(
    manifestActions(manifest)
      .filter((a) => extractInput(a).from === fromId)
      .map((a) => extractInput(a).to)
  );
  return manifest.fields.filter((f) => ids.has(f.id));
};

/** Whether a field is attached to another (and shows no input of its own) */
export const isAttached = (manifest: NostrPostManifest, fieldId: string): boolean =>
  attachedTo(manifest, fieldId) !== undefined;

/** The fields a composer shows inputs for: not hidden while editing, not attached to a text */
export const inputFields = (manifest: NostrPostManifest): PostField[] =>
  manifest.fields.filter((f) => f.visibility?.edit !== 'hidden' && !isAttached(manifest, f.id));

// --- Output contracts --------------------------------------------------------------------------

const tagNames = (event: Pick<UnsignedNostrEvent, 'tags'>): Set<string> =>
  new Set(event.tags.map((t) => t[0]));

/** Why an event is outside an output contract: its kind isn't listed, or a required tag is missing */
export interface OutputMismatch {
  kind: number;
  /** The required tags it lacks; empty when the kind isn't allowed at all */
  missingTags: string[];
}

/** An event against an output contract (`ok` when it may be signed) */
export function eventFits(
  event: Pick<UnsignedNostrEvent, 'kind' | 'tags'>,
  output: ActionOutput
): Result<void, OutputMismatch> {
  const contracts = output.events.filter((c) => c.kind === event.kind);
  if (contracts.length === 0)
    return { success: false, error: { kind: event.kind, missingTags: [] } };
  const names = tagNames(event);
  const missing = contracts.map((c) => (c.requiredTags ?? []).filter((t) => !names.has(t)));
  const best = missing.reduce((a, b) => (b.length < a.length ? b : a));
  return best.length === 0
    ? { success: true, data: undefined }
    : { success: false, error: { kind: event.kind, missingTags: best } };
}

/** Whether `narrow` only narrows `own`: its kinds are own's, with at least own's required tags */
export function narrows(narrow: ActionOutput, own: ActionOutput): boolean {
  return narrow.events.every((contract) =>
    own.events.some(
      (o) =>
        o.kind === contract.kind &&
        (o.requiredTags ?? []).every((t) => (contract.requiredTags ?? []).includes(t))
    )
  );
}

/** The output an action declared in a manifest may produce: the declaration's, else the action's */
export const effectiveOutput = (
  declared: ManifestAction,
  own: ActionOutput | undefined
): ActionOutput | undefined => declared.output ?? own;

// --- Publishing as an action ------------------------------------------------------------------

/** The action publishing is (#557 item 27): its input the fields' values, its output the events */
export const PUBLISH_ACTION = 'publish';

const isAddressable = (kind: number): boolean => kind >= 30000 && kind < 40000;

/**
 * What publishing a post may produce, from `mapTo` (its short form) and the publish formats: the
 * kinds they name, an addressable kind with its `d` tag. The composer checks the post's events
 * against it before signing.
 */
export function publishOutput(manifest: NostrPostManifest): ActionOutput {
  const kinds = new Set<number>([
    ...(manifest.publishFormats ?? []).flatMap((format) => format.kinds),
    ...manifest.fields.flatMap((field) => field.mapTo.map((target) => target.kind)),
  ]);
  return {
    events: [...kinds].map((kind) =>
      isAddressable(kind) ? { kind, requiredTags: ['d'] } : { kind }
    ),
  };
}

// --- Issues ------------------------------------------------------------------------------------

const issue = (
  severity: ManifestIssue['severity'],
  code: string,
  path: string,
  extra: Partial<ManifestIssue> = {}
): ManifestIssue => ({ severity, code, path, ...extra });

/** A declaration's shape: a trigger or a place, an `extract` naming existing fields */
function shapeIssues(manifest: NostrPostManifest, action: ManifestAction, path: string) {
  const issues: ManifestIssue[] = [];
  if ((action.trigger === undefined) === (action.place === undefined)) {
    issues.push(issue('event', 'action-trigger', path));
  }
  if (action.action === EXTRACT_ACTION) {
    const { from, to } = extractInput(action);
    const ids = new Set(manifest.fields.map((f) => f.id));
    if (typeof from !== 'string' || !ids.has(from) || from === to) {
      issues.push(issue('event', 'action-input', `${path}/input/from`));
    }
    if (typeof to !== 'string' || !ids.has(to)) {
      issues.push(issue('event', 'action-input', `${path}/input/to`));
    }
  }
  return issues;
}

/** A declaration against the registered action: its input contract, its output narrowing */
function contractIssues(action: ManifestAction, own: ActionContract, path: string) {
  const issues: ManifestIssue[] = [];
  if (own.input && action.input) {
    const checked = validateValue(action.input, own.input);
    if (!checked.success) {
      issues.push(
        ...checked.error.map((e) =>
          issue('event', 'action-input', `${path}/input${e.location}`, {
            keyword: e.keyword,
            ...(e.limit === undefined ? {} : { limit: e.limit }),
          })
        )
      );
    }
  }
  if (action.output && (!own.output || !narrows(action.output, own.output))) {
    issues.push(issue('event', 'action-output', `${path}/output`));
  }
  return issues;
}

/**
 * The manifest's declared actions: their shape (`action-trigger`, `action-input` of `extract`),
 * and with `registered` against the app's actions: an action it hasn't got is a warning
 * (`action-unavailable`: shown as unavailable), its input and output contracts are `event` issues
 */
export function actionIssues(
  manifest: NostrPostManifest,
  registered?: (id: string) => ActionContract | undefined
): ManifestIssue[] {
  const declared = manifest.actions ?? [];
  return declared.flatMap((action, i) => {
    const path = `/actions/${i}`;
    const issues = shapeIssues(manifest, action, path);
    if (!registered) return issues;
    const own = registered(action.action);
    if (!own) return [...issues, issue('warning', 'action-unavailable', `${path}/action`)];
    return [...issues, ...contractIssues(action, own, path)];
  });
}
