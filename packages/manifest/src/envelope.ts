/**
 * @stufftr/manifest/envelope - A manifest as published (#691, #694): an envelope around one or
 * more bodies, each a spec in a format a renderer reads (`json-render@0.24`).
 *
 * ```json
 * { "$schema": "stufftr:manifest@0.1.0", "id": "venue-review", "version": "0.1.0",
 *   "metadata": { "name": "Venue review" }, "extends": "…", "fields": [ … ], "rules": [ … ],
 *   "persist": { "/theme": "private" }, "components": { "StrStars": "0.2" },
 *   "body": [{ "format": "json-render@0.24", "spec": { "root": "post", "elements": { … } } }] }
 * ```
 *
 * A field's contract (`type`, `schema`, `required`, `mapTo`, `mapBehavior`, `attachTo`) is
 * written in its element's props, or in `fields` under the element's id; the loader spreads it
 * into the props. With more than one body, contracts go in `fields`, so every body publishes the
 * same events.
 *
 * `persist` says where a reader's state is kept between visits (#713): by JSON Pointer into the
 * body's state, a target each (`envelopePersist`).
 *
 * `components` records the contract version each component type was written for (ADR-0024), a
 * string like the format's (`"0.2"`): a type absent, or the whole key, is `"0.1"`, so only types
 * above it are written. The renderer
 * migrates older props to its components' versions before drawing (`@stufftr/render`'s
 * `componentVersions`).
 */

import type { JsonSchema } from '@stufftr/core/helpers/jsonSchema';
import { NOSTR_TARGET_SCHEMA } from './fieldProps';
import type { Rule } from './rules';

/** Limits for manifests from anyone, as #684's dashboards had them: JSON text, elements per spec, depth */
export const MAX_SPEC_TEXT = 200_000;
export const MAX_SPEC_ELEMENTS = 300;
export const MAX_SPEC_DEPTH = 30;
/** How many levels of parents `extends` may have, and how many parents in all (#787) */
export const MAX_EXTENDS_DEPTH = 10;
export const MAX_EXTENDS_PARENTS = 32;
/**
 * How deep a manifest's JSON may nest (objects and arrays): its rules, schemas and templates are
 * read by recursive walkers, which a deeper one from anyone could overflow (#705)
 */
export const MAX_JSON_NESTING = 64;

/** The `$schema` of manifests this code reads */
export const ENVELOPE_SCHEMA_ID = 'stufftr:manifest@0.1.0';

/** A json-render element as the loader reads it (the renderer checks the rest) */
export interface SpecElement {
  type: string;
  props?: Record<string, unknown>;
  children?: string[];
  slots?: Record<string, string[]>;
  [key: string]: unknown;
}

export interface Spec {
  root: string;
  elements: Record<string, SpecElement>;
  state?: Record<string, unknown>;
  [key: string]: unknown;
}

/** One body: a spec in a format (`<name>@<version>`, e.g. `json-render@0.24`) */
export interface BodyEntry {
  format: string;
  spec: Spec;
}

/** A field's contract, in `fields` (the element with the same id takes it) */
export interface FieldContract {
  id: string;
  type?: string;
  schema?: JsonSchema;
  required?: boolean;
  mapTo?: unknown[];
  mapBehavior?: 'first-active' | 'all-active';
  attachTo?: string | null;
}

/** A rule: a JSON Logic check over the post's values; fields and posts name it */
export interface EnvelopeRule {
  id: string;
  check: Rule;
  message?: string;
}

export interface Envelope {
  $schema?: string;
  id: string;
  version: string;
  metadata?: { name?: string; description?: string; author?: string; tags?: string[] };
  extends?: string | string[];
  fields?: FieldContract[];
  rules?: EnvelopeRule[];
  /** Where the reader's state is kept, by JSON Pointer into the body's state (`envelopePersist`) */
  persist?: Record<string, string>;
  /** Kept free for a manifest deployed as an app of its own (#1011): accepted, nothing reads it yet */
  app?: Record<string, unknown>;
  /** The contract version each component type was written for; absent: `"0.1"` (ADR-0024) */
  components?: Record<string, ComponentVersion>;
  body: BodyEntry[];
}

/** A component's contract version (ADR-0024): two whole numbers (`0.2`), compared as numbers */
export type ComponentVersion = string;

/** The version of a component that records none, and of every component until it changes */
export const FIRST_COMPONENT_VERSION: ComponentVersion = '0.1';

/** What a contract version looks like (`0.1`, `0.10`, `1.0`); no nested quantifier, as schema patterns must */
export const COMPONENT_VERSION_PATTERN = '^[0-9]+\\.[0-9]+$';

const VERSION = new RegExp(COMPONENT_VERSION_PATTERN);

/** Whether `value` is a contract version */
export const isComponentVersion = (value: unknown): value is ComponentVersion =>
  typeof value === 'string' && VERSION.test(value);

/** Below zero when `a` is older than `b`, zero when the same, above when newer (`0.10` after `0.9`) */
export function compareComponentVersions(a: ComponentVersion, b: ComponentVersion): number {
  const as = a.split('.').map(Number);
  const bs = b.split('.').map(Number);
  for (let i = 0; i < Math.max(as.length, bs.length); i++) {
    const diff = (as[i] ?? 0) - (bs[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

/** An element type as `components` names it (`StrStars`; registered or not) */
export const COMPONENT_TYPE_PATTERN = '^[A-Za-z][A-Za-z0-9_]*$';

/** The props of a field's contract */
export const CONTRACT_KEYS = [
  'type',
  'schema',
  'required',
  'mapTo',
  'mapBehavior',
  'attachTo',
] as const;

const { additionalProperties: _strict, ...target } = NOSTR_TARGET_SCHEMA;

/** The envelope's shape (the bodies' specs are checked by their renderer) */
export const ENVELOPE_JSON_SCHEMA: JsonSchema = {
  type: 'object',
  required: ['id', 'version', 'body'],
  additionalProperties: false,
  properties: {
    $schema: { type: 'string' },
    id: { type: 'string', minLength: 1, maxLength: 200 },
    version: { type: 'string', minLength: 1, maxLength: 50 },
    metadata: {
      type: 'object',
      additionalProperties: false,
      properties: {
        name: { type: 'string' },
        description: { type: 'string' },
        author: { type: 'string' },
        tags: { type: 'array', items: { type: 'string' } },
      },
    },
    extends: {
      anyOf: [
        { type: 'string', minLength: 1 },
        { type: 'array', items: { type: 'string', minLength: 1 } },
      ],
    },
    fields: {
      type: 'array',
      items: {
        type: 'object',
        required: ['id'],
        additionalProperties: false,
        properties: {
          id: { type: 'string', minLength: 1 },
          type: { type: 'string' },
          schema: { type: 'object' },
          required: { type: 'boolean' },
          mapTo: { type: 'array', items: target },
          mapBehavior: { enum: ['first-active', 'all-active'] },
          attachTo: { type: ['string', 'null'] },
        },
      },
    },
    rules: {
      type: 'array',
      items: {
        type: 'object',
        required: ['id', 'check'],
        additionalProperties: false,
        properties: {
          id: { type: 'string', minLength: 1 },
          check: {},
          message: { type: 'string' },
        },
      },
    },
    persist: {
      type: 'object',
      maxProperties: 50,
      additionalProperties: { type: 'string', minLength: 1 },
    },
    app: {
      type: 'object',
      description: 'Kept free for a manifest deployed as an app of its own; nothing reads it yet',
    },
    components: {
      type: 'object',
      maxProperties: MAX_SPEC_ELEMENTS,
      propertyNames: { pattern: COMPONENT_TYPE_PATTERN },
      additionalProperties: { type: 'string', pattern: COMPONENT_VERSION_PATTERN, maxLength: 20 },
    },
    body: {
      type: 'array',
      minItems: 1,
      items: {
        type: 'object',
        required: ['format', 'spec'],
        additionalProperties: false,
        properties: {
          format: { type: 'string', pattern: '^[a-z][a-z0-9-]*@[0-9][0-9A-Za-z.-]*$' },
          spec: {
            type: 'object',
            required: ['root', 'elements'],
            properties: {
              root: { type: 'string' },
              elements: {
                type: 'object',
                additionalProperties: { type: 'object', required: ['type'] },
              },
            },
          },
        },
      },
    },
  },
};

/**
 * A child's envelope (one with `extends`): every key but `id` may come from a parent, an
 * element may be `null` (removed) or name only what it changes. The merge is checked whole
 */
export const PARTIAL_ENVELOPE_JSON_SCHEMA: JsonSchema = (() => {
  const whole = ENVELOPE_JSON_SCHEMA as { properties: Record<string, JsonSchema> };
  return {
    ...(ENVELOPE_JSON_SCHEMA as object),
    required: ['id'],
    properties: {
      ...whole.properties,
      // `null` takes a parent's entry out
      persist: { type: 'object', additionalProperties: { type: ['string', 'null'] } },
      body: {
        type: 'array',
        items: {
          type: 'object',
          required: ['format'],
          properties: {
            format: { type: 'string' },
            spec: {
              type: 'object',
              properties: {
                root: { type: 'string' },
                elements: { type: 'object', additionalProperties: { type: ['object', 'null'] } },
              },
            },
          },
        },
      },
    },
  };
})();

/** Whether a value looks like an envelope (a `body` array), not format 2 (`format: 2`, `fields` of fields) */
export const isEnvelope = (raw: unknown): raw is Envelope =>
  typeof raw === 'object' && raw !== null && Array.isArray((raw as { body?: unknown }).body);

/** Whether JSON from anywhere is a manifest: a body with a spec to draw, not just a value named `body` */
export const isManifestJson = (json: unknown): json is Envelope =>
  isEnvelope(json) &&
  (json.body as readonly unknown[]).some((it) => !!(it as { spec?: unknown } | null)?.spec);

/** A body's format split into its name and version (`json-render@0.24`) */
export function bodyFormat(format: string): { name: string; version: string } {
  const at = format.lastIndexOf('@');
  return at < 0
    ? { name: format, version: '' }
    : { name: format.slice(0, at), version: format.slice(at + 1) };
}

/** A format an app reads: its name and the versions its renderer reads, most preferred first */
export interface ReadableFormat {
  name: string;
  versions: readonly string[];
}

/**
 * The body to render (#690): the app's most preferred format among those present; within it the
 * exact version the renderer prefers, else the next it lists as readable. Undefined: none fits
 */
export function pickBody(
  body: readonly BodyEntry[],
  formats: readonly ReadableFormat[]
): { entry: BodyEntry; index: number } | undefined {
  for (const { name, versions } of formats) {
    for (const version of versions) {
      const index = body.findIndex((entry) => {
        const found = bodyFormat(entry.format);
        return found.name === name && found.version === version;
      });
      const entry = body[index];
      if (entry) return { entry, index };
    }
  }
  return undefined;
}
