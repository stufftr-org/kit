/**
 * @stufftr/manifest/schemaValidation - Values checked against JSON Schema (draft 2020-12)
 *
 * With `@cfworker/json-schema` (#557 item 30): synchronous, no code generated at runtime (a strict
 * CSP is fine), and it never fetches: a `$ref` names a document registered here
 * (`registerSchemaDocument`), e.g. the shared definitions of our types. Its own error texts aren't
 * used: each issue is a keyword and a location, and `schemaIssueText` words it from messages an app
 * can translate.
 */

import { dereference, type Schema, validate } from '@cfworker/json-schema';
import { unescapePointer } from '@stufftr/core/helpers/json';
import type { JsonSchema } from '@stufftr/core/helpers/jsonSchema';
import { createRegistry } from '@stufftr/core/helpers/registry';
import type { Result } from '@stufftr/core/helpers/result';
import { patternsAreSafe } from './schemaPatterns';
import { refsAreSafe } from './schemaRefs';

/** One way a value fails its schema */
export interface SchemaIssue {
  /** The JSON Schema keyword that failed: `type`, `minimum`, `required`, `pattern`, … */
  keyword: string;
  /** Where in the value, as a JSON pointer (`""` is the value itself, `/venue/name`) */
  location: string;
  /** The keyword's value in the schema (the minimum, the type, the required names), if found */
  limit?: unknown;
}

interface SchemaDocument {
  id: string;
  schema: Schema;
}

// Module state: the schema documents a `$ref` may name
const documents = createRegistry<SchemaDocument>();

/**
 * Registers a schema document under its `$id`, for `$ref`s to name (nothing is fetched);
 * returns the function that removes it
 */
export function registerSchemaDocument(schema: JsonSchema & { $id: string }): () => void {
  return documents.register({ id: schema.$id, schema: schema as Schema });
}

// Keywords whose failure only says a part failed; the part's own issue says why
const WRAPPERS = new Set([
  'properties',
  'patternProperties',
  'additionalProperties',
  'items',
  'prefixItems',
  'contains',
  '$ref',
  '$dynamicRef',
  'allOf',
  'if',
  'then',
  'else',
  'dependentSchemas',
  'unevaluatedProperties',
  'unevaluatedItems',
]);

const pointerSegment = (segment: string): string => unescapePointer(decodeURIComponent(segment));

/** The keyword's value at a keyword location (`#/properties/a/minimum`), following `$ref`s */
function limitAt(root: unknown, lookup: Record<string, unknown>, keywordLocation: string): unknown {
  let node: unknown = root;
  for (const segment of keywordLocation.replace(/^#\/?/, '').split('/').map(pointerSegment)) {
    if (typeof node !== 'object' || node === null) return undefined;
    const value = (node as Record<string, unknown>)[segment];
    node =
      segment === '$ref' && typeof value === 'string'
        ? (lookup[value] ?? limitAt(root, lookup, value.startsWith('#') ? value : ''))
        : value;
  }
  return node;
}

// Cache: the registered documents by their `$id`s, until one is registered or removed
let documentsById: Record<string, Schema | boolean> | undefined;
documents.onChange(() => {
  documentsById = undefined;
});

const documentLookup = (): Record<string, Schema | boolean> => {
  if (!documentsById) {
    const lookup: Record<string, Schema | boolean> = {};
    for (const document of documents.list()) dereference(document.schema, lookup);
    documentsById = lookup;
  }
  return documentsById;
};

// A schema that can't be used: a `$ref` cycle, a `$ref` to nothing, nesting too deep
const unusable: Result<void, SchemaIssue[]> = {
  success: false,
  error: [{ keyword: '$ref', location: '' }],
};

// A pattern that may not run: too long, not compiling, or backtracking badly (`schemaPatterns`)
const unsafePattern: Result<void, SchemaIssue[]> = {
  success: false,
  error: [{ keyword: 'pattern', location: '' }],
};

/** Whether a schema can be validated with: its `$ref`s resolve without a cycle (`schemaRefs`) */
export function schemaIsUsable(schema: JsonSchema): boolean {
  try {
    return refsAreSafe(schema, {
      ...dereference(schema as Schema | boolean, {}),
      ...documentLookup(),
    });
  } catch {
    return false;
  }
}

/**
 * Checks a value against a schema; the issues, if it fails. A schema that can't be used fails
 * every value with a `$ref` issue (`schemaRefs`), rather than throwing.
 */
export function validateValue(value: unknown, schema: JsonSchema): Result<void, SchemaIssue[]> {
  let result: ReturnType<typeof validate>;
  let lookup: Record<string, Schema | boolean>;
  try {
    // The registered documents last: a schema's own `$id` can't replace one of them (#651)
    lookup = { ...dereference(schema as Schema | boolean, {}), ...documentLookup() };
    if (!refsAreSafe(schema, lookup)) return unusable;
    if (!patternsAreSafe(schema)) return unsafePattern;
    result = validate(value, schema as Schema | boolean, '2020-12', lookup, false);
  } catch {
    return unusable;
  }
  if (result.valid) return { success: true, data: undefined };
  const issues = result.errors
    .filter((unit) => !WRAPPERS.has(unit.keyword))
    .map((unit) => {
      const limit = limitAt(schema, lookup, unit.keywordLocation);
      return {
        keyword: unit.keyword,
        location: unit.instanceLocation.replace(/^#/, ''),
        ...(limit === undefined ? {} : { limit }),
      };
    });
  return { success: false, error: issues };
}
