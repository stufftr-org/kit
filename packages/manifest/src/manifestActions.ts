/**
 * @stufftr/manifest/manifestActions - A manifest's declared actions (#598, ADR-0020)
 *
 * `mapTo` and `attachTo` stay data on the field (#557): publishing reads `mapTo`, the attached
 * field's extraction (its plugin's `input` field actions) reads `attachTo`; nothing is expanded
 * when the manifest loads. `actionIssues` checks declarations against the actions registered in
 * the app; `eventFits` checks an event against an output contract before it is signed.
 */

import type { JsonSchema } from '@stufftr/core/helpers/jsonSchema';
import type { Result } from '@stufftr/core/helpers/result';
import type { UnsignedNostrEvent } from '@stufftr/core/nostr/event';
import type { ActionOutput, ActionPlace, ActionTrigger, ManifestAction } from './actionTypes';
import type { ManifestIssue } from './loader';
import { validateValue } from './schemaValidation';
import type { NostrPostManifest, PostField } from './types';

/** What `actionIssues` needs to know of a registered action (an `Action` has it) */
export interface ActionContract {
  trigger?: ActionTrigger;
  place?: ActionPlace;
  input?: JsonSchema;
  output?: ActionOutput;
}

/** The declared uses of a registered action, e.g. every `create-venue-page` */
export const declaredUses = (manifest: NostrPostManifest, action: string): ManifestAction[] =>
  (manifest.actions ?? []).filter((a) => a.action === action);

/** The text field a field is attached to (its `attachTo`; `null` from `extends` clears it) */
export const attachedTo = (manifest: NostrPostManifest, fieldId: string): string | undefined =>
  manifest.fields.find((f) => f.id === fieldId)?.attachTo ?? undefined;

/** The fields attached to a text field, in manifest order */
export const fieldsAttachedTo = (manifest: NostrPostManifest, fromId: string): PostField[] =>
  manifest.fields.filter((f) => f.attachTo === fromId);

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

/**
 * The contracts an event of a declared action is checked against before signing: the action's
 * own (registered) and the declaration's narrowing, both (#598). Undefined when the action has
 * no contract of its own: then it may not publish at all.
 */
export const outputContracts = (
  declared: ManifestAction | undefined,
  own: ActionOutput | undefined
): ActionOutput[] | undefined =>
  own ? (declared?.output ? [own, declared.output] : [own]) : undefined;

/** An event against every contract (`outputContracts`): the first mismatch, else `ok` */
export function eventFitsAll(
  event: Pick<UnsignedNostrEvent, 'kind' | 'tags'>,
  outputs: readonly ActionOutput[]
): Result<void, OutputMismatch> {
  for (const output of outputs) {
    const fits = eventFits(event, output);
    if (!fits.success) return fits;
  }
  return { success: true, data: undefined };
}

// --- Publishing as an action ------------------------------------------------------------------

/** The action publishing is (#557 item 27): its input the fields' values, its output the events */
export const PUBLISH_ACTION = 'publish';

const isAddressable = (kind: number): boolean => kind >= 30000 && kind < 40000;

/** A NIP-22 comment: what a reply to an addressable post (or a comment) becomes */
const COMMENT_KIND = 1111;

/**
 * What publishing a post may produce, from `mapTo` (its short form) and the publish formats: the
 * kinds they name, an addressable kind with its `d` tag. A manifest that publishes notes (kind 1)
 * may also publish them as replies, which become NIP-22 comments (kind 1111, with their `K` and
 * `k` tags). The composer checks the post's events against it before signing.
 */
export function publishOutput(manifest: NostrPostManifest): ActionOutput {
  const kinds = new Set<number>([
    ...(manifest.publishFormats ?? []).flatMap((format) => format.kinds),
    ...manifest.fields.flatMap((field) => field.mapTo.map((target) => target.kind)),
  ]);
  const events = [...kinds].map((kind) =>
    isAddressable(kind) ? { kind, requiredTags: ['d'] } : { kind }
  );
  const reply = kinds.has(1) && !kinds.has(COMMENT_KIND);
  return {
    events: reply ? [...events, { kind: COMMENT_KIND, requiredTags: ['K', 'k'] }] : events,
  };
}

// --- Issues ------------------------------------------------------------------------------------

const issue = (
  severity: ManifestIssue['severity'],
  code: string,
  path: string,
  extra: Partial<ManifestIssue> = {}
): ManifestIssue => ({ severity, code, path, ...extra });

/** A declaration's shape: a trigger or a place */
function shapeIssues(action: ManifestAction, path: string): ManifestIssue[] {
  return (action.trigger === undefined) === (action.place === undefined)
    ? [issue('event', 'action-trigger', path)]
    : [];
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
 * The manifest's declared actions: their shape (`action-trigger`),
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
    const issues = shapeIssues(action, path);
    if (!registered) return issues;
    const own = registered(action.action);
    if (!own) return [...issues, issue('warning', 'action-unavailable', `${path}/action`)];
    return [...issues, ...contractIssues(action, own, path)];
  });
}
