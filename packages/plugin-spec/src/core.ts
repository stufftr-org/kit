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
import type {
  FieldCheckResult,
  FieldPlugin,
  PostField,
  Result,
  ValidationError,
} from '@stufftr/plugins/types';
import { fetchManifestAt } from '@stufftr/render/byAddress';
import { checkManifest } from '@stufftr/render/checkManifest';
import type { LoadedRender } from '@stufftr/render/load';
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
 * The manifest a body makes with the post's other values: theirs (`id`, `version`, `metadata`,
 * `extends`, …) where given and not empty, else a placeholder id and version
 */
export const specEnvelope = (
  body: Body,
  values: Readonly<Record<string, unknown>> = {},
  field = 'body'
): Envelope => {
  // An empty input (null, '') doesn't replace the placeholders
  const given = Object.entries(values).filter(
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

let last: { key: string; found: Promise<LoadedRender> } | undefined;

/**
 * The manifest loaded and checked (`checkManifest`, parents by address: the app's, else relays'),
 * the last one kept: the field's input and its check ask for the same one
 */
export function checkedSpec(manifest: Envelope): Promise<LoadedRender> {
  const key = JSON.stringify(manifest);
  if (last?.key !== key) {
    last = { key, found: checkManifest(manifest, { resolve: (ref) => fetchManifestAt(ref) }) };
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
  async (
    value: unknown,
    field: PostField,
    { values }: { values: Readonly<Record<string, unknown>> }
  ): Promise<FieldCheckResult> => {
    if (!isBody(value)) return { errors: [], warnings: [] };
    const loaded = await checkedSpec(specEnvelope(value, values, field.id));
    return splitIssues(loaded.issues, text);
  };

export const specPlugin: FieldPlugin = {
  id: 'spec',
  type: 'object[]',
  input: specInput,

  validate: (value: unknown, field: PostField): Result<void, ValidationError> =>
    isBody(value)
      ? { success: true, data: undefined }
      : {
          success: false,
          error: { field: field.id, message: 'Must be a list of specs', code: 'INVALID_TYPE' },
        },

  check: specCheck(),
};
