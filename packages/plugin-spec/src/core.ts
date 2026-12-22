/**
 * @stufftr/plugin-spec - Core
 *
 * The `spec` field plugin (#560): a field whose value is a manifest's body, the list of its
 * formats and specs (`[{ format: "json-render@0.24", spec: { root, elements } }]`). Its check loads
 * the manifest it makes with the post's other values (`id`, `version`, `extends`, …) and checks its
 * spec against the registered components (`checkManifest`): fatal issues block publishing,
 * the others are warnings. No DOM.
 */

import { ENVELOPE_SCHEMA_ID, type Envelope } from '@stufftr/manifest/envelope';
import type { ManifestIssue } from '@stufftr/manifest/loader';
import type { FieldCheckResult, FieldPlugin, PostField } from '@stufftr/plugins/types';
import { fetchManifestAt } from '@stufftr/render/byAddress';
import { checkManifest } from '@stufftr/render/checkManifest';
import type { LoadedRender } from '@stufftr/render/load';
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

/**
 * A value as the manifest has it: the manifest form holds a key with no field of its own as JSON
 * text (`extends` as `"kind1-standard-post"`), so text that is JSON (starting with `"`, `[` or
 * `{`) is read; other text stays as it is
 */
const keyValue = (value: unknown): unknown => {
  if (typeof value !== 'string' || !/^\s*["[{]/.test(value)) return value;
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return value;
  }
};

/**
 * Values by element id under their keys' names (`keys`), a group's rows too; JSON text read, and
 * a row's empty inputs left out
 */
const named = (
  values: Readonly<Record<string, unknown>>,
  keys: Readonly<Record<string, string>>,
  inner = false
): Record<string, unknown> =>
  Object.fromEntries(
    Object.entries(values).flatMap(([id, value]) => {
      if (inner && (value === undefined || value === null || value === '')) return [];
      const read =
        value !== null && typeof value === 'object' && !Array.isArray(value)
          ? named(value as Record<string, unknown>, keys, true)
          : keyValue(value);
      return [[keys[id] ?? id, read]];
    })
  );

/** The ids → keys a field's element gives (`keys`, the manifest form's) */
export const keysOf = (field?: { input?: unknown }): Record<string, string> => {
  const keys = (field?.input as { keys?: unknown } | undefined)?.keys;
  return keys !== null && typeof keys === 'object' ? (keys as Record<string, string>) : {};
};

/** Where the field publishes a post type placed inline (`input.relays`), if set */
export const relaysOf = (field?: { input?: unknown }): string[] | undefined => {
  const relays = (field?.input as { relays?: unknown } | undefined)?.relays;
  return Array.isArray(relays)
    ? relays.filter((r): r is string => typeof r === 'string')
    : undefined;
};

/**
 * The manifest a body makes with the post's other values (by element id: named with `keys`):
 * theirs (`id`, `version`, `metadata`, `extends`, …; JSON text read) where given and not empty,
 * else a placeholder id and version
 */
export const specEnvelope = (
  body: Body,
  values: Readonly<Record<string, unknown>> = {},
  field = 'body',
  keys: Readonly<Record<string, string>> = {}
): Envelope => {
  // An empty input (null, '') doesn't replace the placeholders
  const given = Object.entries(named(values, keys)).filter(
    ([key, value]) => key !== field && value !== undefined && value !== null && value !== ''
  );
  return {
    $schema: ENVELOPE_SCHEMA_ID,
    id: 'spec',
    version: '1.0.0',
    ...Object.fromEntries(given),
    body,
  } as Envelope;
};

let last: { key: string; catalog: object; found: Promise<LoadedRender> } | undefined;

/**
 * The manifest loaded and checked (`checkManifest`, parents by address: the app's, else relays'),
 * the last one kept while the registered components stay: the field's input and its check ask for
 * the same one
 */
export function checkedSpec(manifest: Envelope): Promise<LoadedRender> {
  const key = JSON.stringify(manifest);
  const catalog = registeredCatalog();
  if (last?.key !== key || last.catalog !== catalog) {
    const found = checkManifest(manifest, { resolve: (ref) => fetchManifestAt(ref) });
    last = { key, catalog, found };
  }
  return last.found;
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
    return checkedSpec(specEnvelope(value, values, field.id, keysOf(field))).then((loaded) =>
      splitIssues(loaded.issues, text)
    );
  };

export const specPlugin: FieldPlugin = {
  id: 'spec',
  type: 'object[]',
  input: specInput,

  check: specCheck(),
};
