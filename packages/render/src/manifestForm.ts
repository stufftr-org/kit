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
  formProps,
  PROPS_FORM_ROOT,
  type PropNode,
  type PropProblem,
  type PropsForm,
  propsForm,
} from './propsForm';

/** The body's field: its element id and the post's key */
export const MANIFEST_BODY = 'body';

/** The envelope's keys the form doesn't edit as fields: the format, and the body (its own field) */
const NOT_FIELDS = new Set(['$schema', MANIFEST_BODY]);

export type ManifestForm = PropsForm;

/** Element ids → prop names, a group's columns too (ids are unique in the form) */
const keyNames = (nodes: readonly PropNode[]): Record<string, string> =>
  Object.fromEntries(
    nodes.flatMap((node) => [[node.id, node.name], ...Object.entries(keyNames(node.columns ?? []))])
  );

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
          // The keys' element ids → names: the spec field reads the manifest from the values
          keys: keyNames(form.nodes),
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

/** The manifest the form's values make (`/post`), or the keys whose JSON doesn't parse */
export function manifestOf(
  form: ManifestForm,
  values: Readonly<Record<string, unknown>>
): Result<Envelope, PropProblem[]> {
  const props = formProps(form, values);
  if (!props.success) return props;
  const keys = Object.fromEntries(
    Object.entries(props.data).filter(([, value]) => value !== undefined)
  );
  const body = values[MANIFEST_BODY];
  return {
    success: true,
    data: {
      $schema: ENVELOPE_SCHEMA_ID,
      ...keys,
      body: Array.isArray(body) ? body : [],
    } as Envelope,
  };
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
  /** The values a JSON object makes */
  fromJson: (json: Readonly<Record<string, unknown>>) => Record<string, unknown>;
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
  fromJson: (json) => ({
    ...fieldValues(form, json),
    [MANIFEST_BODY]: Array.isArray(json[MANIFEST_BODY]) ? json[MANIFEST_BODY] : [],
  }),
});
