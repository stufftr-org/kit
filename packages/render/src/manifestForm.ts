/**
 * @stufftr/render/manifestForm - The manifest that describes manifests (#560): writing a manifest
 * is composing a post of it. Its fields are the envelope's keys from the envelope's JSON Schema
 * (`ENVELOPE_JSON_SCHEMA`) through `propsForm` (each a field by its schema, a key with no field of
 * its own as JSON), and its body a `spec` field (`StrSpec`, `@stufftr/plugin-spec`). `manifestOf`
 * turns the post's values back into the envelope.
 */

import type { JsonSchema } from '@stufftr/core/helpers/jsonSchema';
import type { Result } from '@stufftr/core/helpers/result';
import {
  ENVELOPE_JSON_SCHEMA,
  ENVELOPE_SCHEMA_ID,
  type Envelope,
} from '@stufftr/manifest/envelope';
import { fieldList } from '@stufftr/manifest/envelopeFields';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import { titled } from './catalog';
import {
  fieldValues,
  formPropsAsFar,
  PROPS_FORM_ROOT,
  type PropProblem,
  type PropsForm,
  propsForm,
} from './propsForm';

/** The body's field: its element id and the post's key */
export const MANIFEST_BODY = 'body';

/** The envelope's keys the form doesn't edit as fields: the format, and the body (its own field) */
const NOT_FIELDS = new Set(['$schema', MANIFEST_BODY]);

export type ManifestForm = PropsForm;

/**
 * The form for a manifest (`envelope`: one to edit), its labels from `labels` (an editor's
 * messages), else the keys' titles; `relays`: where the body's field publishes a post type placed
 * inline (#701), as the manifest itself is (default: the user's relays)
 */
export function manifestForm(
  envelope: Partial<Envelope> = {},
  labels: Readonly<Record<string, string>> = {},
  relays?: readonly string[]
): ManifestForm {
  const all = (ENVELOPE_JSON_SCHEMA as { properties?: Record<string, JsonSchema> }).properties;
  const properties = Object.fromEntries(
    Object.entries(all ?? {}).filter(([key]) => !NOT_FIELDS.has(key))
  );
  const given = Object.fromEntries(
    Object.entries(envelope).filter(([key]) => !NOT_FIELDS.has(key))
  );
  const form = propsForm(titled(properties), given, labels, { jsonFields: true });
  const root = form.spec.elements[PROPS_FORM_ROOT];
  const spec = {
    ...form.spec,
    elements: {
      ...form.spec.elements,
      ...(root
        ? { [PROPS_FORM_ROOT]: { ...root, children: [...(root.children ?? []), MANIFEST_BODY] } }
        : {}),
      [MANIFEST_BODY]: {
        type: 'StrSpec',
        props: {
          label: labels[MANIFEST_BODY] ?? 'Body',
          hint: MANIFEST_BODY,
          description: 'What it draws: its elements, each with its props',
          type: 'object[]',
          required: true,
          mapTo: [],
          // The form's keys: the spec field makes the manifest from the values as publishing does
          form: form.nodes,
          ...(relays ? { relays: [...relays] } : {}),
        },
        children: [],
      },
    },
  };
  const post = {
    ...form.post,
    id: 'manifest-form',
    fields: fieldList(spec).map((placed) => placed.field),
  } as NostrPostManifest;
  const values = {
    ...form.values,
    ...(envelope.body ? { [MANIFEST_BODY]: envelope.body } : {}),
  };
  return { ...form, spec, post, values };
}

/**
 * The manifest the form's values make (`/post`; `body`: the body's, if not its value), as far as
 * they read, and the keys whose JSON doesn't parse (left out). The one builder: the spec field
 * checks what publishing publishes. Unset keys stay unset (the check names a missing `id`), and
 * `$schema` is the format's, whatever the values hold
 */
export function manifestAsFar(
  form: Pick<ManifestForm, 'nodes'>,
  values: Readonly<Record<string, unknown>>,
  body: unknown = values[MANIFEST_BODY]
): { manifest: Envelope; problems: PropProblem[] } {
  const { props, problems } = formPropsAsFar(form, values);
  const keys = Object.entries(props).filter(
    ([name, value]) => value !== undefined && !NOT_FIELDS.has(name)
  );
  const manifest = {
    ...Object.fromEntries(keys),
    $schema: ENVELOPE_SCHEMA_ID,
    body: Array.isArray(body) ? body : [],
  } as Envelope;
  return { manifest, problems };
}

/** The manifest the form's values make (`manifestAsFar`), or the keys whose JSON doesn't parse */
export function manifestOf(
  form: Pick<ManifestForm, 'nodes'>,
  values: Readonly<Record<string, unknown>>,
  body?: unknown
): Result<Envelope, PropProblem[]> {
  const { manifest, problems } = manifestAsFar(form, values, body ?? values[MANIFEST_BODY]);
  return problems.length > 0
    ? { success: false, error: problems }
    : { success: true, data: manifest };
}

/** The form as a post type `StrPost` draws (its `.manifest`): its spec as the body */
export const manifestFormEnvelope = (form: ManifestForm): Envelope =>
  ({
    $schema: ENVELOPE_SCHEMA_ID,
    id: form.post.id,
    version: form.post.version,
    body: [{ format: 'json-render@0.24', spec: form.spec }],
  }) as Envelope;

/**
 * How a post's values and JSON map (`StrPost`'s `jsonCodec`, its Form / JSON switch): the post's
 * values by field, unless a post type writes them otherwise
 */
export interface JsonCodec {
  toJson: (values: Readonly<Record<string, unknown>>) => unknown;
  /** The values a JSON object makes, or why it makes none (the values then stay as they are) */
  fromJson: (json: Readonly<Record<string, unknown>>) => Result<Record<string, unknown>, string>;
}

/**
 * The manifest form's codec (#560): its JSON is the manifest itself (the editor's JSON mode), not
 * the form's fields; while a JSON key doesn't parse, the values as they are
 */
export const manifestFormJson = (form: ManifestForm): JsonCodec => ({
  toJson: (values) => {
    const made = manifestOf(form, values);
    return made.success ? made.data : values;
  },
  // A JSON without a body list (a typo, `"bodies"`) would empty the form's: refused (#705)
  fromJson: (json) =>
    Array.isArray(json[MANIFEST_BODY])
      ? {
          success: true,
          data: { ...fieldValues(form, json), [MANIFEST_BODY]: json[MANIFEST_BODY] },
        }
      : { success: false, error: `"${MANIFEST_BODY}" must be a list` },
});
