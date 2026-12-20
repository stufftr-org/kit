/**
 * @stufftr/manifest/schemaRefs - `$ref` cycles in a schema, found before validating (#651)
 *
 * A field's schema may come from a relay. A `$ref` that leads back to itself without going into
 * the value (`{ "$ref": "#" }`, `#/$defs/a` → `#/$defs/b` → `#/$defs/a`, also through `allOf`,
 * `anyOf`, `not`, `if`, …) makes the validator recurse forever. Recursion that goes into the value
 * (`properties`, `items`) ends with the value, so it stays allowed. A `$ref` to something that
 * isn't a schema (`#/$defs/b/$ref`) is refused too.
 */

import { unescapePointer } from '@stufftr/core/helpers/json';

type Node = Record<string, unknown>;

const isNode = (value: unknown): value is Node =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Keywords whose schemas apply to the same value as their own */
const IN_PLACE_LISTS = ['allOf', 'anyOf', 'oneOf'];
const IN_PLACE_ONE = ['not', 'if', 'then', 'else'];

const segment = (part: string): string => unescapePointer(decodeURIComponent(part));

/** What a JSON pointer (`/$defs/a`) names in a document */
function atPointer(root: unknown, pointer: string): unknown {
  let node = root;
  for (const part of pointer.split('/').slice(1).map(segment)) {
    if (!isNode(node) && !Array.isArray(node)) return undefined;
    node = (node as Node)[part];
  }
  return node;
}

/** The schema a `$ref` names: in this document (`#…`), or a registered one (`lookup`) */
function target(ref: string, root: unknown, lookup: Readonly<Record<string, unknown>>): unknown {
  const hash = ref.indexOf('#');
  const base = hash === -1 ? ref : ref.slice(0, hash);
  const fragment = hash === -1 ? '' : ref.slice(hash + 1);
  const document = base === '' ? root : lookup[base];
  if (fragment === '' || !fragment.startsWith('/')) {
    // A plain `$anchor` or the document itself; anchors are left to the validator
    return fragment === '' ? document : (lookup[ref] ?? true);
  }
  return atPointer(document, fragment);
}

/** The schemas that apply to the same value as this one */
function inPlace(node: Node): unknown[] {
  return [
    ...IN_PLACE_LISTS.flatMap((key) => (Array.isArray(node[key]) ? (node[key] as unknown[]) : [])),
    ...IN_PLACE_ONE.map((key) => node[key]),
    ...(isNode(node.dependentSchemas) ? Object.values(node.dependentSchemas) : []),
  ].filter((schema) => schema !== undefined);
}

/**
 * Whether a schema's `$ref`s are safe to validate with: no cycle that doesn't go into the value,
 * every local `$ref` naming a schema. `lookup` holds the registered documents by `$id`.
 */
export function refsAreSafe(
  schema: unknown,
  lookup: Readonly<Record<string, unknown>> = {}
): boolean {
  const done = new Set<unknown>();
  // The schemas a schema applies to the same value, each with the document it's in: its `$ref`'s
  // and the in-place ones; undefined for a `$ref` to nothing
  const sameValue = (node: Node, root: unknown): [unknown, unknown][] | undefined => {
    const own = inPlace(node).map((child): [unknown, unknown] => [child, root]);
    if (typeof node.$ref !== 'string') return own;
    const named = target(node.$ref, root, lookup);
    if (named === undefined) return undefined;
    return [[named, node.$ref.startsWith('#') ? root : named], ...own];
  };
  // Each schema reached is checked twice at most: its in-place schemas, then what goes into the value
  const check = (node: unknown, root: unknown, path: Set<unknown>): boolean => {
    if (typeof node === 'boolean') return true;
    if (!isNode(node) || path.has(node)) return false;
    const next = new Set(path).add(node);
    const same = sameValue(node, root);
    if (!same?.every(([child, childRoot]) => check(child, childRoot, next))) return false;
    if (done.has(node)) return true;
    done.add(node);
    // Schemas that apply to parts of the value start a new path
    return intoValue(node).every((child) => check(child, root, new Set()));
  };
  return check(schema, schema, new Set());
}

/** The schemas that apply to parts of the value, and definitions */
function intoValue(node: Node): unknown[] {
  const maps = ['properties', 'patternProperties', '$defs', 'definitions'];
  const ones = [
    'items',
    'additionalProperties',
    'contains',
    'propertyNames',
    'unevaluatedItems',
    'unevaluatedProperties',
  ];
  return [
    ...maps.flatMap((key) => (isNode(node[key]) ? Object.values(node[key] as Node) : [])),
    ...ones.map((key) => node[key]).filter((s) => s !== undefined && !Array.isArray(s)),
    ...(Array.isArray(node.prefixItems) ? (node.prefixItems as unknown[]) : []),
  ];
}
