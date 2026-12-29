/**
 * @stufftr/manifest/schemaRefs - `$ref` cycles in a schema, found before validating (#651)
 *
 * A field's schema may come from a relay. A `$ref` that leads back to itself without going into
 * the value (`{ "$ref": "#" }`, `#/$defs/a` → `#/$defs/b` → `#/$defs/a`, also through `allOf`,
 * `anyOf`, `not`, `if`, …) makes the validator recurse forever. Recursion that goes into the value
 * (`properties`, `items`) ends with the value, so it stays allowed. A `$ref` to something that
 * isn't a schema (`#/$defs/b/$ref`) is refused too.
 */

import { isObject, unescapePointer } from '@stufftr/core/helpers/json';
import { decodeUriPart } from '@stufftr/core/helpers/textNormalize';

type Node = Record<string, unknown>;

const isNode = (value: unknown): value is Node => isObject(value);

/** Keywords whose schemas apply to the same value as their own */
const IN_PLACE_LISTS = ['allOf', 'anyOf', 'oneOf'];
const IN_PLACE_ONE = ['not', 'if', 'then', 'else'];

/** A pointer segment; one that isn't valid percent-encoding is taken as written (#705) */
export const pointerSegment = (part: string): string => unescapePointer(decodeUriPart(part));

/** What a JSON pointer (`/$defs/a`) names in a document */
function atPointer(root: unknown, pointer: string): unknown {
  let node = root;
  for (const part of pointer.split('/').slice(1).map(pointerSegment)) {
    if (!isNode(node) && !Array.isArray(node)) return undefined;
    node = (node as Node)[part];
  }
  return node;
}

/**
 * Every schema of a document carrying an anchor (`$anchor`, `$dynamicAnchor`), by its name: all
 * of them, whatever `$id` they're under, so a name that could mean several is checked as each
 */
function anchorsOf(root: unknown): Map<string, Node[]> {
  const found = new Map<string, Node[]>();
  const seen = new Set<unknown>();
  const note = (node: Node): void => {
    for (const name of [node.$anchor, node.$dynamicAnchor]) {
      if (typeof name === 'string') found.set(name, [...(found.get(name) ?? []), node]);
    }
  };
  const walk = (value: unknown): void => {
    if ((!isNode(value) && !Array.isArray(value)) || seen.has(value)) return;
    seen.add(value);
    if (isNode(value)) note(value);
    for (const child of Object.values(value)) walk(child);
  };
  walk(root);
  return found;
}

/**
 * The schemas a `$ref` (or `$dynamicRef`) can name, each with its document: in this one (`#…`) or
 * a registered one (`lookup`, by `$id`), by pointer or by anchor; none: it names nothing
 */
function targets(
  ref: string,
  root: unknown,
  lookup: Readonly<Record<string, unknown>>,
  anchors: (document: unknown) => Map<string, Node[]>
): [unknown, unknown][] {
  const hash = ref.indexOf('#');
  const base = hash === -1 ? ref : ref.slice(0, hash);
  const fragment = hash === -1 ? '' : ref.slice(hash + 1);
  const document = base === '' ? root : lookup[base];
  if (document === undefined) return [];
  if (fragment === '') return [[document, document]];
  if (fragment.startsWith('/')) {
    const named = atPointer(document, fragment);
    return named === undefined ? [] : [[named, document]];
  }
  // A plain anchor: every schema carrying it (also one indexed whole under `<base>#<anchor>`)
  const registered = lookup[ref];
  return [
    ...(anchors(document).get(fragment) ?? []).map((node): [unknown, unknown] => [node, document]),
    ...(registered === undefined ? [] : [[registered, registered] as [unknown, unknown]]),
  ];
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
 * every `$ref` and `$dynamicRef` naming a schema (a `$dynamicRef` checked as each schema its name
 * could mean). `lookup` holds the registered documents by `$id`.
 */
export function refsAreSafe(
  schema: unknown,
  lookup: Readonly<Record<string, unknown>> = {}
): boolean {
  const done = new Set<unknown>();
  const indexed = new Map<unknown, Map<string, Node[]>>();
  const anchors = (document: unknown) => {
    const known = indexed.get(document);
    if (known) return known;
    const found = anchorsOf(document);
    indexed.set(document, found);
    return found;
  };
  // The schemas a schema applies to the same value, each with the document it's in: its refs'
  // and the in-place ones; undefined for a ref to nothing
  const sameValue = (node: Node, root: unknown): [unknown, unknown][] | undefined => {
    const own = inPlace(node).map((child): [unknown, unknown] => [child, root]);
    const refs = [node.$ref, node.$dynamicRef].filter((ref) => ref !== undefined);
    if (refs.some((ref) => typeof ref !== 'string')) return undefined;
    const named = (refs as string[]).map((ref) => targets(ref, root, lookup, anchors));
    if (named.some((found) => found.length === 0)) return undefined;
    return [...named.flat(), ...own];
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
