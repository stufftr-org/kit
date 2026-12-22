/**
 * @stufftr/plugin-spec - Core
 *
 * The `spec` field plugin (#560): a field whose value is a manifest's body, the list of its
 * formats and specs (`[{ format: "json-render@0.24", spec: { root, elements } }]`). Its check loads
 * the manifest it makes with the post's other values (`id`, `version`, `extends`, …; as publishing
 * makes it, `fieldManifest`) and checks its
 * spec against the registered components (`checkManifest`): fatal issues block publishing,
 * the others are warnings. No DOM.
 */

import { ENVELOPE_SCHEMA_ID, type Envelope } from '@stufftr/manifest/envelope';
import type { ManifestIssue } from '@stufftr/manifest/loader';
import type { FieldCheckResult, FieldPlugin, PostField } from '@stufftr/plugins/types';
import { fetchManifestAt } from '@stufftr/render/byAddress';
import { checkManifest } from '@stufftr/render/checkManifest';
import type { LoadedRender } from '@stufftr/render/load';
import { manifestAsFar } from '@stufftr/render/manifestForm';
import type { PropNode, PropProblem } from '@stufftr/render/propsForm';
import { registeredCatalog } from '@stufftr/render/registry';
import { RENDER_FORMAT, RENDER_VERSIONS } from '@stufftr/render/schema';
import { specInput } from './input';

type Body = Envelope['body'];

/** A body to start from: one json-render spec with an empty section */
export const emptyBody = (): Body => [
  {
    format: `${RENDER_FORMAT}@${RENDER_VERSIONS[RENDER_VERSIONS.length - 1]}`,
    spec: { root: 'page', elements: { page: { type: 'StrSection', props: {}, children: [] } } },
  },
];

/** Whether a value is a body: a list of objects, each with a format and a spec */
export const isBody = (value: unknown): value is Body =>
  Array.isArray(value) &&
  value.every(
    (entry) =>
      typeof entry === 'object' &&
      entry !== null &&
      typeof (entry as { format?: unknown }).format === 'string' &&
      typeof (entry as { spec?: unknown }).spec === 'object'
  );

/** The manifest form's keys a field's element gives (`input.form`, `manifestForm`'s), if any */
export const formOf = (field?: { input?: unknown }): PropNode[] | undefined => {
  const form = (field?.input as { form?: unknown } | undefined)?.form;
  return Array.isArray(form) ? (form as PropNode[]) : undefined;
};

/** Where the field publishes a post type placed inline (`input.relays`), if set */
export const relaysOf = (field?: { input?: unknown }): string[] | undefined => {
  const relays = (field?.input as { relays?: unknown } | undefined)?.relays;
  return Array.isArray(relays)
    ? relays.filter((r): r is string => typeof r === 'string')
    : undefined;
};

/**
 * The manifest a body makes with the post's other values, as publishing makes it
 * (`manifestAsFar` of `@stufftr/render/manifestForm`, by the form's keys `formOf(field)`), and the
 * keys whose JSON doesn't parse. A body alone (a spec field outside the manifest form) gets a
 * placeholder id and version: nothing else could give them
 */
export const fieldManifest = (
  body: Body,
  values: Readonly<Record<string, unknown>> = {},
  field?: { input?: unknown }
): { manifest: Envelope; problems: PropProblem[] } => {
  const form = formOf(field);
  if (form) return manifestAsFar({ nodes: form }, values, body);
  const manifest = { $schema: ENVELOPE_SCHEMA_ID, id: 'spec', version: '1.0.0', body } as Envelope;
  return { manifest, problems: [] };
};

/** How many checked manifests are kept: a page's spec fields each keep theirs */
const KEPT = 8;

// Module state: the checks kept (newest last), for the registered components they ran with
let kept = new Map<string, Promise<LoadedRender>>();
let keptFor: object | undefined;

/**
 * The manifest loaded and checked (`checkManifest`, parents by address: the app's, else relays'),
 * the last few kept while the registered components stay: the field's input and its check ask for
 * the same one, and spec fields on one page don't push each other out. A check that failed isn't
 * kept: the next one asks again (#705)
 */
export function checkedSpec(manifest: Envelope): Promise<LoadedRender> {
  const key = JSON.stringify(manifest);
  const catalog = registeredCatalog();
  if (keptFor !== catalog) {
    kept = new Map();
    keptFor = catalog;
  }
  const known = kept.get(key);
  if (known) {
    // Used again: the newest
    kept.delete(key);
    kept.set(key, known);
    return known;
  }
  const found = checkManifest(manifest, { resolve: (ref) => fetchManifestAt(ref) });
  const own = kept;
  own.set(key, found);
  found.catch(() => {
    if (own.get(key) === found) own.delete(key);
  });
  while (own.size > KEPT) own.delete(own.keys().next().value as string);
  return found;
}

/** The check's issues as texts: fatal ones block, the rest are warnings */
export const splitIssues = (
  issues: readonly ManifestIssue[],
  text: (issue: ManifestIssue) => string
): FieldCheckResult => ({
  errors: issues.filter((issue) => issue.severity === 'fatal').map(text),
  warnings: issues.filter((issue) => issue.severity !== 'fatal').map(text),
});

/** What an issue says without an app's texts */
const plainText = (issue: ManifestIssue): string =>
  [issue.detail ?? issue.code, issue.path].filter(Boolean).join(' at ');

/** The field's check, issues read with `text` */
export const specCheck =
  (text: (issue: ManifestIssue) => string = plainText) =>
  (
    value: unknown,
    field: PostField,
    { values }: { values: Readonly<Record<string, unknown>> }
  ): FieldCheckResult | Promise<FieldCheckResult> => {
    // Answered at once when there's nothing to load, so publishing sees a value of the wrong type
    if (value === undefined || value === null) return { errors: [], warnings: [] };
    if (!isBody(value)) return { errors: ['Must be a list of specs'], warnings: [] };
    const { manifest, problems } = fieldManifest(value, values, field);
    // A key that doesn't parse: publishing refuses it, its own field says why
    if (problems.length > 0)
      return { errors: problems.map((p) => `${p.name}: ${p.problem}`), warnings: [] };
    return checkedSpec(manifest).then((loaded) => splitIssues(loaded.issues, text));
  };

export const specPlugin: FieldPlugin = {
  id: 'spec',
  type: 'object[]',
  input: specInput,

  check: specCheck(),
};
